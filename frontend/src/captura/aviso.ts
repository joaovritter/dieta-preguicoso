import { milhar } from '../lib/format';
import type { Registro } from '../lib/types';

/** Frase do aviso do modo preguiçoso: "café da manhã e almoço registrados · 666 kcal". */
export function avisoDeGravados(registros: Pick<Registro, 'refeicao_nome' | 'calorias_total'>[]): string {
  const nomes = registros.map((r) => r.refeicao_nome.toLowerCase());
  const lista = nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}` : nomes[0];
  const total = registros.reduce((soma, r) => soma + r.calorias_total, 0);
  return `${lista} ${nomes.length > 1 ? 'registrados' : 'registrado'} · ${milhar(total)} kcal`;
}
