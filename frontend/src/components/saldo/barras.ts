export interface SegmentosGasto {
  escala: number;
  base: number;
  atividades: Array<{ id: string; pct: number }>;
  comeuPct: number;
  passou: boolean;
}

const pct = (valor: number, escala: number) => (escala > 0 ? Math.round((valor / escala) * 1000) / 10 : 0);

/** Percentuais (1 casa) das barras "gastou" e "comeu" sobre a mesma escala: o maior entre gasto e comido. */
export function segmentosGasto(
  baseKcal: number,
  atividades: Array<{ id: string; kcal: number }>,
  comeu: number,
): SegmentosGasto {
  const gastoTotal = baseKcal + atividades.reduce((soma, a) => soma + a.kcal, 0);
  const escala = Math.max(gastoTotal, comeu);
  return {
    escala,
    base: pct(baseKcal, escala),
    atividades: atividades.map((a) => ({ id: a.id, pct: pct(a.kcal, escala) })),
    comeuPct: pct(comeu, escala),
    passou: comeu > gastoTotal,
  };
}

const MARGEM_MANTER_KCAL = 150;

/** O saldo anda na direção do objetivo? Déficit para perder, superávit para ganhar, perto de zero para manter. */
export function saldoNaDirecao(saldo: number, objetivo: 'perder_peso' | 'manter' | 'ganhar_massa'): boolean {
  if (objetivo === 'perder_peso') return saldo < 0;
  if (objetivo === 'ganhar_massa') return saldo > 0;
  return Math.abs(saldo) <= MARGEM_MANTER_KCAL;
}
