import { AppError } from '../lib/erros.js';
import { parsearGrupos, textoOpcional } from './parse.js';
import type { ResultadoAudio, ResultadoVisao } from './tipos.js';

/**
 * Leitura da resposta do Gemini: envelope, JSON e tipos de arquivo. Puro de
 * propósito — é o que dá para testar sem tocar na rede.
 */
interface RespostaGemini {
  candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
}

/**
 * O navegador rotula áudio gravado em webm ora como `audio/webm`, ora como
 * `video/webm`, e às vezes anexa o codec. A API quer o tipo limpo.
 */
export function normalizarMime(mimetype: string): string {
  const limpo = mimetype.split(';')[0]?.trim().toLowerCase() ?? '';
  if (limpo === 'video/webm') return 'audio/webm';
  if (limpo === 'audio/x-m4a' || limpo === 'audio/m4a') return 'audio/mp4';
  if (limpo === 'audio/x-wav') return 'audio/wav';
  return limpo;
}

/** Tira o texto de dentro do envelope da resposta. */
export function textoDaResposta(corpo: unknown): string {
  const partes = (corpo as RespostaGemini)?.candidates?.[0]?.content?.parts;
  const texto = partes?.map((p) => p.text ?? '').join('') ?? '';
  if (texto.trim() === '') {
    throw new AppError('IA_RESPOSTA_INVALIDA', 'a IA não respondeu nada. mande de novo');
  }
  return texto;
}

export function parsearVisao(bruto: string): ResultadoVisao {
  const grupos = parsearGrupos(bruto);
  const descricao = textoOpcional(bruto, 'descricao');
  return {
    grupos,
    descricao:
      descricao ||
      grupos.flatMap((g) => g.alimentos.map((a) => a.nome)).join(', ') ||
      'foto sem alimento identificado',
  };
}

export function parsearAudio(bruto: string): ResultadoAudio {
  return { grupos: parsearGrupos(bruto), transcricao: textoOpcional(bruto, 'transcricao') };
}

