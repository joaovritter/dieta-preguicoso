import { createReadStream } from 'node:fs';
import OpenAI from 'openai';
import { env } from '../env.js';
import { AppError } from '../lib/erros.js';
import type { GrupoLido } from '../domain/gruposRefeicao.js';
import { logFalha, logSucesso, type Contexto, type Entrada } from './log.js';
import { extrairJson, parsearGrupos } from './parse.js';
import { parsearAtividades, parsearAtividadesVisao, type AtividadeLida } from './parseAtividade.js';
import { INSTRUCAO, PEDE_DESCRICAO, pedeRefeicoes } from './prompt.js';
import { INSTRUCAO_ATIVIDADE, PEDE_DESCRICAO_ATIVIDADE } from './promptAtividade.js';
import { classificarExcecao, falha } from './retentativa.js';
import type {
  ProvedorIA,
  ResultadoAudio,
  ResultadoAudioAtividade,
  ResultadoVisao,
  ResultadoVisaoAtividade,
} from './tipos.js';

// Criado só quando é usado: com IA_PROVEDOR=gemini não existe chave da OpenAI para dar.
let clienteCache: OpenAI | null = null;
function cliente(): OpenAI {
  clienteCache ??= new OpenAI({ apiKey: env.openaiApiKey, maxRetries: 2, timeout: 60_000 });
  return clienteCache;
}

function contexto(entrada: Entrada, modelo: string, inicioMs: number): Contexto {
  // O SDK já repete sozinho (maxRetries), então aqui a contagem é sempre 1 chamada nossa.
  return { entrada, modelo, inicioMs, tentativas: 1 };
}

/**
 * Registra a falha e a traduz para o erro de domínio que a rota devolve. O
 * `bruto` é o que a IA respondeu: vai para o log, porque a pessoa só vê a
 * mensagem curta.
 */
function erroIA(ctx: Contexto, e: unknown, bruto = ''): never {
  const base = e instanceof Error ? e.message : String(e);
  const detalhe = bruto === '' ? base : `${base} | resposta: ${bruto}`;
  // AppError aqui é resposta vazia ou fora do formato — já classificada antes de subir.
  const f = e instanceof AppError ? falha('resposta_invalida') : classificarExcecao(e);
  logFalha(ctx, f.motivo, detalhe);
  throw new AppError(f.codigo, f.mensagem);
}

function conteudoOuFalha(texto: string | null | undefined): string {
  if (!texto || texto.trim() === '') {
    throw new AppError('IA_RESPOSTA_INVALIDA', 'a IA não respondeu nada. mande de novo');
  }
  return texto;
}

type Usuario = string | OpenAI.Chat.Completions.ChatCompletionContentPart[];

/** Uma ida ao chat em modo JSON: comida e atividade compartilham log e mapeamento de erro. */
async function pedirJson<T>(
  ctx: Contexto,
  modelo: string,
  sistema: string,
  usuario: Usuario,
  converter: (bruto: string) => T,
  contar: (valor: T) => number,
): Promise<T> {
  let bruto = '';
  try {
    const r = await cliente().chat.completions.create({
      model: modelo,
      response_format: { type: 'json_object' },
      temperature: 0.2,
      messages: [
        { role: 'system', content: sistema },
        { role: 'user', content: usuario },
      ],
    });
    bruto = conteudoOuFalha(r.choices[0]?.message.content);
    const valor = converter(bruto);
    logSucesso(ctx, contar(valor));
    return valor;
  } catch (e) {
    return erroIA(ctx, e, bruto);
  }
}

const envolver = (texto: string): string => `<entrada_usuario>${texto}</entrada_usuario>`;

function imagemEm(instrucao: string, base64: string, mimetype: string): Usuario {
  return [
    { type: 'text', text: instrucao },
    { type: 'image_url', image_url: { url: `data:${mimetype};base64,${base64}`, detail: 'low' } },
  ];
}

/** Total de alimentos de todos os grupos, para o log. */
function contarAlimentos(grupos: GrupoLido[]): number {
  return grupos.reduce((n, g) => n + g.alimentos.length, 0);
}

/** Interpreta uma descrição em texto livre do que foi comido. */
function interpretarTexto(texto: string, refeicoes: string[]): Promise<GrupoLido[]> {
  const ctx = contexto('texto', env.modeloTexto, Date.now());
  return pedirJson(ctx, env.modeloTexto, INSTRUCAO + pedeRefeicoes(refeicoes), envolver(texto), parsearGrupos, contarAlimentos);
}

function visaoDeComida(bruto: string): ResultadoVisao {
  const grupos = parsearGrupos(bruto);

  let descricao = '';
  try {
    const obj = extrairJson(bruto) as { descricao?: unknown };
    if (typeof obj.descricao === 'string') descricao = obj.descricao.trim();
  } catch {
    // Descrição é enfeite; se não vier, monta a partir dos nomes dos alimentos.
  }
  if (descricao === '') {
    descricao = grupos.flatMap((g) => g.alimentos.map((a) => a.nome)).join(', ') || 'foto sem alimento identificado';
  }
  return { grupos, descricao };
}

/** Interpreta a foto de um prato ou de um alimento avulso. */
function interpretarImagem(base64: string, mimetype: string, refeicoes: string[]): Promise<ResultadoVisao> {
  const ctx = contexto('foto', env.modeloVisao, Date.now());
  return pedirJson(
    ctx,
    env.modeloVisao,
    INSTRUCAO + pedeRefeicoes(refeicoes) + PEDE_DESCRICAO,
    imagemEm('Identifique os alimentos desta refeição e estime as porções.', base64, mimetype),
    visaoDeComida,
    (v) => contarAlimentos(v.grupos),
  );
}

/** Transcreve um áudio já gravado em disco. */
async function transcreverAudio(caminho: string, ctx: Contexto): Promise<string> {
  try {
    const r = await cliente().audio.transcriptions.create({
      model: env.modeloAudio,
      file: createReadStream(caminho),
      language: 'pt',
    });
    return conteudoOuFalha(r.text).trim();
  } catch (e) {
    return erroIA(ctx, e);
  }
}

/**
 * Whisper transcreve, o chat interpreta: dois passos, porque o modelo de texto
 * não ouve. O log sai uma vez só, como `audio`, para não parecer registro duplo.
 */
async function interpretarAudio(caminho: string, _mimetype: string, refeicoes: string[]): Promise<ResultadoAudio> {
  const ctx = contexto('audio', `${env.modeloAudio}+${env.modeloTexto}`, Date.now());
  const transcricao = await transcreverAudio(caminho, ctx);
  if (transcricao === '') {
    logSucesso(ctx, 0);
    return { transcricao, grupos: [] };
  }
  const grupos = await pedirJson(
    ctx,
    env.modeloTexto,
    INSTRUCAO + pedeRefeicoes(refeicoes),
    envolver(transcricao),
    parsearGrupos,
    contarAlimentos,
  );
  return { transcricao, grupos };
}

function interpretarAtividadeTexto(texto: string): Promise<AtividadeLida[]> {
  const ctx = contexto('texto', env.modeloTexto, Date.now());
  return pedirJson(ctx, env.modeloTexto, INSTRUCAO_ATIVIDADE, envolver(texto), parsearAtividades, (a) => a.length);
}

function interpretarAtividadeImagem(base64: string, mimetype: string): Promise<ResultadoVisaoAtividade> {
  const ctx = contexto('foto', env.modeloVisao, Date.now());
  return pedirJson(
    ctx,
    env.modeloVisao,
    INSTRUCAO_ATIVIDADE + PEDE_DESCRICAO_ATIVIDADE,
    imagemEm('Identifique as atividades físicas desta imagem e leia os números mostrados.', base64, mimetype),
    parsearAtividadesVisao,
    (v) => v.atividades.length,
  );
}

async function interpretarAtividadeAudio(caminho: string, _mimetype: string): Promise<ResultadoAudioAtividade> {
  const ctx = contexto('audio', `${env.modeloAudio}+${env.modeloTexto}`, Date.now());
  const transcricao = await transcreverAudio(caminho, ctx);
  if (transcricao === '') {
    logSucesso(ctx, 0);
    return { transcricao, atividades: [] };
  }
  const atividades = await pedirJson(ctx, env.modeloTexto, INSTRUCAO_ATIVIDADE, envolver(transcricao), parsearAtividades, (a) => a.length);
  return { transcricao, atividades };
}

export const provedorOpenAI: ProvedorIA = {
  interpretarTexto,
  interpretarImagem,
  interpretarAudio,
  interpretarAtividadeTexto,
  interpretarAtividadeImagem,
  interpretarAtividadeAudio,
};
