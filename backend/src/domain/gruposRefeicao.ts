import { detectarRefeicao, paraMinutos } from './refeicao.js';
import { dataLocal, localParaUtc, parseData } from './tempo.js';
import type { Alimento, Refeicao } from './tipos.js';

const MAX_ALIMENTOS = 40;

/** Grupo como a IA devolve, já parseado: `refeicao` é o nome citado, ou nulo. */
export interface GrupoLido {
  refeicao: string | null;
  alimentos: Alimento[];
}

export interface GrupoMontado {
  refeicao: Refeicao;
  alimentos: Alimento[];
}

function normalizar(nome: string): string {
  return nome
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .trim()
    .toLowerCase();
}

/**
 * Casa cada grupo lido com uma refeição do usuário. Nome nulo ou desconhecido
 * vira a refeição do horário de `base`; grupos que caem na mesma refeição se
 * juntam na ordem da primeira aparição; grupo vazio some; o total é limitado.
 */
export function montarGrupos(
  lidos: GrupoLido[],
  refeicoes: Refeicao[],
  base: Date,
  timezone: string,
): GrupoMontado[] {
  const porNome = new Map(refeicoes.map((r) => [normalizar(r.nome), r]));
  const montados = new Map<string, GrupoMontado>();
  let restante = MAX_ALIMENTOS;

  for (const lido of lidos) {
    if (restante === 0) break;
    const alimentos = lido.alimentos.slice(0, restante);
    if (alimentos.length === 0) continue;
    restante -= alimentos.length;

    const refeicao =
      (lido.refeicao !== null ? porNome.get(normalizar(lido.refeicao)) : undefined) ??
      detectarRefeicao(base, timezone, refeicoes);
    const existente = montados.get(refeicao.id);
    if (existente) existente.alimentos.push(...alimentos);
    else montados.set(refeicao.id, { refeicao, alimentos });
  }

  return [...montados.values()];
}

/**
 * Instante em que uma refeição citada é registrada. A refeição do horário fica
 * na `base`; uma outra usa o início dela no dia local de `base`, a menos que
 * esse início ainda esteja no futuro (`agora`) — aí cai na `base`.
 */
export function horarioDaRefeicao(
  refeicao: Refeicao,
  base: Date,
  agora: Date,
  timezone: string,
  refeicoes: Refeicao[],
): Date {
  if (refeicao.id === detectarRefeicao(base, timezone, refeicoes).id) return base;

  const dia = parseData(dataLocal(base, timezone));
  if (!dia) return base;
  const minutos = paraMinutos(refeicao.inicio);
  const inicio = localParaUtc(dia.ano, dia.mes, dia.dia, Math.floor(minutos / 60), minutos % 60, timezone);
  return inicio.getTime() <= agora.getTime() ? inicio : base;
}
