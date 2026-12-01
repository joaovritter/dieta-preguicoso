import { z } from 'zod';
import { AppError } from '../lib/erros.js';
import { CATALOGO, SLUGS_ATIVIDADE, slugOuGenerico, type SlugAtividade } from '../domain/catalogoAtividades.js';
import { extrairJson } from './parse.js';

export interface AtividadeLida {
  tipo: SlugAtividade;
  nome: string;
  duracao_min: number | null;
  esforco: number | null;
  fc_media: number | null;
  distancia_km: number | null;
  kcal_aparelho: number | null;
  kcal_aparelho_ativas: boolean | null;
}

const MAX_ATIVIDADES = 20;

/** Número solto, "30 min" ou "312 kcal"; qualquer outra coisa é null. */
function numeroOuNull(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string') {
    const m = /-?\d+(?:[.,]\d+)?/.exec(v.replace(/\s/g, ''));
    return m ? Number(m[0].replace(',', '.')) : null;
  }
  return null;
}

/** Lê o número e o descarta (null) se ficar fora da faixa — as mesmas das CHECKs da tabela. */
function naFaixa(v: unknown, min: number, max: number, inteiro: boolean, exclusivoMin = false): number | null {
  const bruto = numeroOuNull(v);
  if (bruto === null) return null;
  const n = inteiro ? Math.round(bruto) : bruto;
  if (exclusivoMin ? n <= min : n < min) return null;
  return n > max ? null : n;
}

function lerAtividade(item: unknown): AtividadeLida | null {
  if (typeof item !== 'object' || item === null) return null;
  const o = item as Record<string, unknown>;
  const tipo = slugOuGenerico(typeof o.tipo === 'string' ? o.tipo.trim() : '');
  const nome = typeof o.nome === 'string' ? o.nome.trim().slice(0, 120) : '';
  return {
    tipo,
    nome: nome || CATALOGO[tipo].nome,
    duracao_min: naFaixa(o.duracao_min, 1, 1440, true),
    esforco: naFaixa(o.esforco, 0, 10, true),
    fc_media: naFaixa(o.fc_media, 40, 230, false),
    distancia_km: naFaixa(o.distancia_km, 0, Infinity, false, true),
    kcal_aparelho: naFaixa(o.kcal_aparelho, 0, Infinity, false),
    kcal_aparelho_ativas: typeof o.kcal_aparelho_ativas === 'boolean' ? o.kcal_aparelho_ativas : null,
  };
}

export function parsearAtividades(bruto: string): AtividadeLida[] {
  const obj = extrairJson(bruto) as { atividades?: unknown } | null;
  if (!obj || !Array.isArray(obj.atividades)) {
    throw new AppError('IA_RESPOSTA_INVALIDA', 'não entendi o que a IA respondeu. mande de novo');
  }
  return obj.atividades
    .map(lerAtividade)
    .filter((a): a is AtividadeLida => a !== null)
    .slice(0, MAX_ATIVIDADES);
}

/** Lê uma chave de texto opcional do JSON da IA, sem derrubar o registro se faltar. */
function textoOpcional(bruto: string, chave: string): string {
  try {
    const valor = (extrairJson(bruto) as Record<string, unknown>)[chave];
    return typeof valor === 'string' ? valor.trim() : '';
  } catch {
    return '';
  }
}

export function parsearAtividadesVisao(bruto: string): { atividades: AtividadeLida[]; descricao: string } {
  const atividades = parsearAtividades(bruto);
  return {
    atividades,
    descricao:
      textoOpcional(bruto, 'descricao') || atividades.map((a) => a.nome).join(', ') || 'imagem sem atividade identificada',
  };
}

export function parsearAtividadesAudio(bruto: string): { transcricao: string; atividades: AtividadeLida[] } {
  return { atividades: parsearAtividades(bruto), transcricao: textoOpcional(bruto, 'transcricao') };
}

/** Atividade vinda do cliente (confirmar/prévia): entrada do usuário, então fora de faixa é erro. */
export const atividadeEntradaSchema = z.object({
  tipo: z.enum(SLUGS_ATIVIDADE),
  nome: z.string().trim().min(1).max(120),
  duracao_min: z.number().int().min(1).max(1440),
  esforco: z.number().int().min(0).max(10).nullish().transform((v) => v ?? null),
  fc_media: z.number().min(40).max(230).nullish().transform((v) => v ?? null),
  distancia_km: z.number().gt(0).nullish().transform((v) => v ?? null),
  kcal_aparelho: z.number().min(0).nullish().transform((v) => v ?? null),
  kcal_aparelho_ativas: z.boolean().nullish().transform((v) => v ?? null),
});
