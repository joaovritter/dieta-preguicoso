import { z } from 'zod';
import { AppError } from '../lib/erros.js';
import { arredondar } from '../domain/nutricao.js';
import type { GrupoLido } from '../domain/gruposRefeicao.js';
import type { Alimento } from '../domain/tipos.js';

/**
 * A IA às vezes devolve número como string ("42"), às vezes com unidade ("42 g"),
 * às vezes null. Nada disso é motivo para derrubar o registro do usuário — extrai
 * o que der e trata o resto como zero.
 */
/** Primeiro número de um texto ("42 g", "4,2 km", ".5"); vírgula vira ponto. null se não houver. */
export function extrairNumero(texto: string): number | null {
  const m = /-?(?:\d+(?:[.,]\d+)?|[.,]\d+)/.exec(texto.replace(/\s/g, ''));
  return m ? Number(m[0].replace(',', '.')) : null;
}

const numeroTolerante = z.preprocess((v) => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  if (typeof v === 'string') {
    return extrairNumero(v) ?? 0;
  }
  return 0;
}, z.number().min(0).max(20000));

const alimentoSchema = z.object({
  nome: z.string().trim().min(1).max(120),
  quantidade_estimada: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() !== '' ? v.trim() : 'não informado'),
    z.string().max(60),
  ),
  calorias: numeroTolerante,
  carboidrato_g: numeroTolerante,
  proteina_g: numeroTolerante,
  gordura_g: numeroTolerante,
});

const grupoSchema = z.object({
  // Qualquer coisa que não seja texto vira "sem refeição citada".
  refeicao: z.preprocess((v) => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null), z.string().nullable()),
  alimentos: z.array(alimentoSchema).max(40),
});

const respostaSchema = z.object({
  refeicoes: z.array(grupoSchema).max(100).optional(),
  alimentos: z.array(alimentoSchema).max(40).optional(),
});

/** Schema público para validar alimentos vindos do cliente (tela de confirmação). */
export const alimentoEntradaSchema = alimentoSchema;

/**
 * JSON da IA, tolerando cerca de markdown e texto solto em volta. Compartilhado:
 * quem lê uma chave avulsa da resposta precisa da mesma tolerância que os alimentos.
 */
export function extrairJson(bruto: string): unknown {
  const texto = bruto.trim();
  try {
    return JSON.parse(texto);
  } catch {
    // Alguns modelos embrulham o JSON em ```json ... ``` ou em texto solto.
    const inicio = texto.indexOf('{');
    const fim = texto.lastIndexOf('}');
    if (inicio === -1 || fim <= inicio) {
      throw new AppError('IA_RESPOSTA_INVALIDA', 'não entendi o que a IA respondeu. mande de novo');
    }
    try {
      return JSON.parse(texto.slice(inicio, fim + 1));
    } catch {
      throw new AppError('IA_RESPOSTA_INVALIDA', 'não entendi o que a IA respondeu. mande de novo');
    }
  }
}

/** Lê uma chave de texto opcional do JSON da IA, sem derrubar o registro se faltar. */
export function textoOpcional(bruto: string, chave: string): string {
  try {
    const obj = extrairJson(bruto) as Record<string, unknown>;
    const valor = obj[chave];
    return typeof valor === 'string' ? valor.trim() : '';
  } catch {
    return '';
  }
}

/** Total de alimentos de todos os grupos, para o log. */
export function contarAlimentos(grupos: GrupoLido[]): number {
  return grupos.reduce((n, g) => n + g.alimentos.length, 0);
}

function arredondarAlimento(a: z.infer<typeof alimentoSchema>): Alimento {
  return {
    nome: a.nome,
    quantidade_estimada: a.quantidade_estimada,
    calorias: arredondar(a.calorias),
    carboidrato_g: arredondar(a.carboidrato_g),
    proteina_g: arredondar(a.proteina_g),
    gordura_g: arredondar(a.gordura_g),
  };
}

/**
 * Lê a resposta da IA em grupos por refeição. Aceita `{"refeicoes":[...]}` e o
 * formato antigo `{"alimentos":[...]}` (um grupo sem refeição citada). Resposta
 * sem nenhuma lista de alimentos é inválida; lista vazia é válida — o chamador
 * decide que não há o que gravar.
 */
export function parsearGrupos(bruto: string): GrupoLido[] {
  const resultado = respostaSchema.safeParse(extrairJson(bruto));
  const dados = resultado.success ? resultado.data : null;
  const grupos: GrupoLido[] = dados?.refeicoes?.length
    ? dados.refeicoes.map((g) => ({ refeicao: g.refeicao, alimentos: g.alimentos.map(arredondarAlimento) }))
    : dados?.alimentos
      ? [{ refeicao: null, alimentos: dados.alimentos.map(arredondarAlimento) }]
      : [];
  if (grupos.length === 0) {
    throw new AppError(
      'IA_RESPOSTA_INVALIDA',
      'a IA não reconheceu nenhum alimento aí. tente outra foto ou escreva o que você comeu',
    );
  }
  return grupos;
}

const RE_ML = /(\d+(?:[.,]\d+)?)\s*(ml|mls|mililitros?|l|litros?|copos?|garrafas?)?/i;

/**
 * Extrai um volume de água de texto livre ("bebi 300ml", "dois copos" não conta —
 * só número). Copo = 250ml, garrafa = 500ml, litro = 1000ml.
 */
export function extrairMililitros(texto: string): number | null {
  const m = RE_ML.exec(texto);
  if (!m?.[1]) return null;
  const valor = Number(m[1].replace(',', '.'));
  if (!Number.isFinite(valor) || valor <= 0) return null;

  const unidade = m[2]?.toLowerCase() ?? 'ml';
  const fator = unidade.startsWith('l') ? 1000
    : unidade.startsWith('copo') ? 250
    : unidade.startsWith('garrafa') ? 500
    : 1;
  const ml = Math.round(valor * fator);
  return ml > 0 && ml <= 10000 ? ml : null;
}
