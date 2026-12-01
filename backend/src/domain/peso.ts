export interface Pesagem {
  peso_kg: number;
  registrado_em: Date;
}

/**
 * Peso vigente num dia: o último ponto antes do fim do dia; se o dia é anterior a todos
 * os pontos, o primeiro; sem pontos, o peso atual do perfil.
 */
export function pesoDoDia(
  pesagens: Pesagem[],
  fimDoDia: Date,
  pesoAtual: number | null,
): number | null {
  if (pesagens.length === 0) return pesoAtual;
  const ordenadas = [...pesagens].sort(
    (a, b) => a.registrado_em.getTime() - b.registrado_em.getTime(),
  );
  let vigente = ordenadas[0]!;
  for (const ponto of ordenadas) {
    if (ponto.registrado_em.getTime() < fimDoDia.getTime()) vigente = ponto;
  }
  return vigente.peso_kg;
}
