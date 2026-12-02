import type { AtividadeEntrada, AtividadeLida } from '../../lib/types';

/** Espelho de exibição do catálogo do backend (`catalogoAtividades.ts`): slug + nome. */
export const TIPOS_ATIVIDADE: Array<{ slug: string; nome: string }> = [
  { slug: 'musculacao', nome: 'musculação' },
  { slug: 'corrida', nome: 'corrida' },
  { slug: 'caminhada', nome: 'caminhada' },
  { slug: 'esteira', nome: 'esteira' },
  { slug: 'bike', nome: 'bike' },
  { slug: 'bike_ergometrica', nome: 'bike ergométrica / spinning' },
  { slug: 'natacao', nome: 'natação' },
  { slug: 'crossfit', nome: 'crossfit / funcional' },
  { slug: 'hyrox', nome: 'hyrox' },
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
  { slug: 'escada_simulada', nome: 'escada simulada (stairmaster)' },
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

export const CAMPOS_NUMERICOS = ['duracao_min', 'esforco', 'fc_media', 'distancia_km', 'kcal_aparelho'] as const;
export type CampoNumerico = (typeof CAMPOS_NUMERICOS)[number];

/** Faixas aceitas pelo backend, numa só definição: confirmação, detalhe e testes leem daqui. */
export const FAIXAS: Record<CampoNumerico, { valido: (n: number) => boolean; texto: string }> = {
  duracao_min: { valido: (n) => Number.isInteger(n) && n >= 1 && n <= 1440, texto: 'inteiro de 1 a 1440' },
  esforco: { valido: (n) => Number.isInteger(n) && n >= 0 && n <= 10, texto: 'inteiro de 0 a 10' },
  fc_media: { valido: (n) => Number.isInteger(n) && n >= 40 && n <= 230, texto: 'inteiro de 40 a 230' },
  distancia_km: { valido: (n) => n >= 0.01 && n <= 9999.99, texto: 'de 0,01 a 9999,99' },
  kcal_aparelho: { valido: (n) => n >= 0 && n <= 999999.9, texto: 'de 0 a 999999,9' },
};

/** Duração válida para o backend (inteiro de 1 a 1440 min). */
export function duracaoValida(minutos: number | null): minutos is number {
  return minutos !== null && FAIXAS.duracao_min.valido(minutos);
}

/** Campos preenchidos (duração incluída) cujo valor está fora da faixa; campo vazio não conta. */
export function camposForaDaFaixa(l: Pick<AtividadeLida, CampoNumerico>): CampoNumerico[] {
  return CAMPOS_NUMERICOS.filter((c) => l[c] !== null && !FAIXAS[c].valido(l[c]));
}

/** Linha pronta para a prévia/confirmação, ou null sem duração válida ou com algum campo fora da faixa. */
export function paraEntrada(l: AtividadeLida): AtividadeEntrada | null {
  if (!duracaoValida(l.duracao_min) || camposForaDaFaixa(l).length > 0) return null;
  return {
    tipo: l.tipo,
    nome: l.nome.trim() === '' ? nomeDoTipo(l.tipo) : l.nome.trim(),
    duracao_min: l.duracao_min,
    esforco: l.esforco,
    fc_media: l.fc_media,
    distancia_km: l.distancia_km,
    kcal_aparelho: l.kcal_aparelho,
    kcal_aparelho_ativas: l.kcal_aparelho_ativas,
  };
}

/**
 * Entrada para a prévia: como `paraEntrada`, mas distância inválida vai como null (ela não entra na kcal;
 * o backend valida a faixa). Confirmar continua exigindo tudo válido (`paraEntrada`).
 */
export function paraPrevia(l: AtividadeLida): AtividadeEntrada | null {
  const dist = l.distancia_km;
  return paraEntrada(dist !== null && !FAIXAS.distancia_km.valido(dist) ? { ...l, distancia_km: null } : l);
}

/** Só as linhas com duração, guardando o índice de origem para devolver o kcal à linha certa. */
export function montarPrevia(linhas: AtividadeLida[]): { indices: number[]; atividades: AtividadeEntrada[] } {
  const indices: number[] = [];
  const atividades: AtividadeEntrada[] = [];
  linhas.forEach((l, i) => {
    const entrada = paraPrevia(l);
    if (entrada === null) return;
    indices.push(i);
    atividades.push(entrada);
  });
  return { indices, atividades };
}

/** Confirmar exige ao menos uma atividade, duração em todas e nenhum campo fora da faixa. */
export function podeConfirmar(linhas: AtividadeLida[]): boolean {
  return linhas.length > 0 && linhas.every((l) => duracaoValida(l.duracao_min) && camposForaDaFaixa(l).length === 0);
}

/** Payload final de confirmação; null se alguma linha estiver sem duração ou com campo fora da faixa. */
export function montarConfirmacao(linhas: AtividadeLida[]): AtividadeEntrada[] | null {
  if (!podeConfirmar(linhas)) return null;
  return linhas.map((l) => paraEntrada(l) as AtividadeEntrada);
}

/** "1.200": ponto com exatamente 3 dígitos, sem vírgula — em pt-BR parece milhar, então não é aceito. */
export function ambiguoComPonto(texto: string): boolean {
  return /^\d+\.\d{3}$/.test(texto.trim());
}

/** Texto digitado → número (ou null se vazio/inválido). Só decimal simples: "0x64", "1e2" e "1.200" não valem. */
export function lerNumero(texto: string): number | null {
  const t = texto.trim();
  if (ambiguoComPonto(t)) return null;
  if (!/^(\d+([.,]\d*)?|[.,]\d+)$/.test(t)) return null;
  const n = Number(t.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

/** Texto digitado de cada campo numérico (mantém "5," enquanto a pessoa digita). */
export type Rascunho = Record<CampoNumerico, string>;

export function rascunhoDe(l: AtividadeLida): Rascunho {
  const t = (n: number | null) => (n === null ? '' : String(n));
  return { duracao_min: t(l.duracao_min), esforco: t(l.esforco), fc_media: t(l.fc_media), distancia_km: t(l.distancia_km), kcal_aparelho: t(l.kcal_aparelho) };
}

/**
 * Texto de um campo → número, null se vazio. Texto não vazio que não é número vira NaN: ele não passa
 * em nenhuma faixa, então prévia, confirmação e salvamento o tratam como inválido sem caso especial.
 */
export function lerCampo(texto: string): number | null {
  if (texto.trim() === '') return null;
  return lerNumero(texto) ?? NaN;
}

/** Converte o rascunho em números só na hora de montar prévia/confirmação. */
export function aplicarRascunho(l: AtividadeLida, r: Rascunho): AtividadeLida {
  return {
    ...l,
    duracao_min: lerCampo(r.duracao_min),
    esforco: lerCampo(r.esforco),
    fc_media: lerCampo(r.fc_media),
    distancia_km: lerCampo(r.distancia_km),
    kcal_aparelho: lerCampo(r.kcal_aparelho),
  };
}

/** Mensagem por campo (`helperText`) para o que está vazio-obrigatório, ilegível ou fora da faixa; sem chave = ok. */
export function errosDoRascunho(r: Rascunho): Partial<Record<CampoNumerico, string>> {
  const erros: Partial<Record<CampoNumerico, string>> = {};
  if (lerCampo(r.duracao_min) === null) erros.duracao_min = 'informe a duração';
  for (const c of CAMPOS_NUMERICOS) {
    const n = lerCampo(r[c]);
    if (n === null) continue;
    if (Number.isNaN(n)) erros[c] = ambiguoComPonto(r[c]) ? 'use vírgula para decimais (ex.: 1,5)' : 'só números';
    else if (!FAIXAS[c].valido(n)) erros[c] = FAIXAS[c].texto;
  }
  return erros;
}

/**
 * Erros que já podem aparecer: o campo perdeu o foco (`tocados`) ou a pessoa tentou confirmar/salvar.
 * Duração vazia aparece sempre (é obrigatória e o aviso já era imediato).
 */
export function errosVisiveis(r: Rascunho, tocados: readonly CampoNumerico[], tentou: boolean): Partial<Record<CampoNumerico, string>> {
  const erros = errosDoRascunho(r);
  for (const c of CAMPOS_NUMERICOS) {
    const vazioObrigatorio = c === 'duracao_min' && r.duracao_min.trim() === '';
    if (!tentou && !tocados.includes(c) && !vazioObrigatorio) delete erros[c];
  }
  return erros;
}
