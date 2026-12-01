import type { AtividadeEntrada, AtividadeLida } from '../../lib/types';

/** Espelho de exibição do catálogo do backend (`catalogoAtividades.ts`): slug + nome. */
export const TIPOS_ATIVIDADE: Array<{ slug: string; nome: string }> = [
  { slug: 'musculacao', nome: 'musculação' },
  { slug: 'corrida', nome: 'corrida' },
  { slug: 'caminhada', nome: 'caminhada' },
  { slug: 'bike', nome: 'bike' },
  { slug: 'bike_ergometrica', nome: 'bike ergométrica / spinning' },
  { slug: 'natacao', nome: 'natação' },
  { slug: 'crossfit', nome: 'crossfit / funcional' },
  { slug: 'futebol', nome: 'futebol' },
  { slug: 'volei', nome: 'vôlei' },
  { slug: 'basquete', nome: 'basquete' },
  { slug: 'tenis', nome: 'tênis' },
  { slug: 'beach_tennis', nome: 'beach tennis' },
  { slug: 'danca', nome: 'dança' },
  { slug: 'yoga', nome: 'yoga' },
  { slug: 'pilates', nome: 'pilates' },
  { slug: 'luta', nome: 'luta / artes marciais' },
  { slug: 'remo', nome: 'remo' },
  { slug: 'eliptico', nome: 'elíptico' },
  { slug: 'escada', nome: 'escada' },
  { slug: 'trilha', nome: 'trilha' },
  { slug: 'skate', nome: 'skate' },
  { slug: 'surfe', nome: 'surfe' },
  { slug: 'hidroginastica', nome: 'hidroginástica' },
  { slug: 'alongamento', nome: 'alongamento' },
  { slug: 'exercicio_generico', nome: 'exercício genérico' },
];

export function nomeDoTipo(slug: string): string {
  return TIPOS_ATIVIDADE.find((t) => t.slug === slug)?.nome ?? slug;
}

export function linhaVazia(): AtividadeLida {
  return {
    tipo: 'exercicio_generico',
    nome: nomeDoTipo('exercicio_generico'),
    duracao_min: null,
    esforco: null,
    fc_media: null,
    distancia_km: null,
    kcal_aparelho: null,
    kcal_aparelho_ativas: null,
  };
}

/** kcal do aparelho aceito pelo backend: 0 a 999999.9. */
export function kcalAparelhoValida(n: number): boolean {
  return n >= 0 && n <= 999999.9;
}

/** Duração válida para o backend (inteiro de 1 a 1440 min). */
export function duracaoValida(minutos: number | null): minutos is number {
  return minutos !== null && Number.isInteger(minutos) && minutos >= 1 && minutos <= 1440;
}

/**
 * Linha pronta para a prévia/confirmação, ou null sem duração válida. Campos fora da faixa
 * do backend viram null (a pessoa ainda está digitando); `kcal_aparelho` fora de 0–999999.9 também.
 */
export function paraEntrada(l: AtividadeLida): AtividadeEntrada | null {
  if (!duracaoValida(l.duracao_min)) return null;
  const esforco = l.esforco !== null && Number.isInteger(l.esforco) && l.esforco >= 0 && l.esforco <= 10 ? l.esforco : null;
  const fc = l.fc_media !== null && Number.isInteger(l.fc_media) && l.fc_media >= 40 && l.fc_media <= 230 ? l.fc_media : null;
  const distancia = l.distancia_km !== null && l.distancia_km > 0 && l.distancia_km <= 9999.99 ? l.distancia_km : null;
  return {
    tipo: l.tipo,
    nome: l.nome.trim() === '' ? nomeDoTipo(l.tipo) : l.nome.trim(),
    duracao_min: l.duracao_min,
    esforco,
    fc_media: fc,
    distancia_km: distancia,
    kcal_aparelho: l.kcal_aparelho !== null && kcalAparelhoValida(l.kcal_aparelho) ? l.kcal_aparelho : null,
    kcal_aparelho_ativas: l.kcal_aparelho_ativas,
  };
}

/** Só as linhas com duração, guardando o índice de origem para devolver o kcal à linha certa. */
export function montarPrevia(linhas: AtividadeLida[]): { indices: number[]; atividades: AtividadeEntrada[] } {
  const indices: number[] = [];
  const atividades: AtividadeEntrada[] = [];
  linhas.forEach((l, i) => {
    const entrada = paraEntrada(l);
    if (entrada === null) return;
    indices.push(i);
    atividades.push(entrada);
  });
  return { indices, atividades };
}

/** Confirmar exige ao menos uma atividade e duração em todas. */
export function podeConfirmar(linhas: AtividadeLida[]): boolean {
  return linhas.length > 0 && linhas.every((l) => duracaoValida(l.duracao_min));
}

/** Payload final de confirmação; null se alguma linha estiver sem duração. */
export function montarConfirmacao(linhas: AtividadeLida[]): AtividadeEntrada[] | null {
  if (!podeConfirmar(linhas)) return null;
  return linhas.map((l) => paraEntrada(l) as AtividadeEntrada);
}

/** Texto digitado → número (ou null se vazio/inválido). */
export function lerNumero(texto: string): number | null {
  const n = Number(texto.replace(',', '.'));
  return texto.trim() === '' || !Number.isFinite(n) ? null : n;
}

export const CAMPOS_NUMERICOS = ['duracao_min', 'esforco', 'fc_media', 'distancia_km', 'kcal_aparelho'] as const;
export type CampoNumerico = (typeof CAMPOS_NUMERICOS)[number];
/** Texto digitado de cada campo numérico (mantém "5," enquanto a pessoa digita). */
export type Rascunho = Record<CampoNumerico, string>;

export function rascunhoDe(l: AtividadeLida): Rascunho {
  const t = (n: number | null) => (n === null ? '' : String(n));
  return { duracao_min: t(l.duracao_min), esforco: t(l.esforco), fc_media: t(l.fc_media), distancia_km: t(l.distancia_km), kcal_aparelho: t(l.kcal_aparelho) };
}

/** Converte o rascunho em números só na hora de montar prévia/confirmação. */
export function aplicarRascunho(l: AtividadeLida, r: Rascunho): AtividadeLida {
  return {
    ...l,
    duracao_min: lerNumero(r.duracao_min),
    esforco: lerNumero(r.esforco),
    fc_media: lerNumero(r.fc_media),
    distancia_km: lerNumero(r.distancia_km),
    kcal_aparelho: lerNumero(r.kcal_aparelho),
  };
}
