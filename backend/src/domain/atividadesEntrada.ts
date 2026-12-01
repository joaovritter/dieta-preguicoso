import type { AtividadeLida } from '../ai/parseAtividade.js';
import { calcularKcal, type MetodoCalculo, type PerfilUsado } from './gasto.js';

/** Há ao menos uma atividade e todas têm duração (sem ela não dá para calcular nem gravar). */
export function atividadesCompletas(lidas: AtividadeLida[]): boolean {
  return lidas.length > 0 && lidas.every((a) => a.duracao_min !== null);
}

/** Kcal de cada atividade lida, na mesma ordem; `null` onde falta a duração. */
export function previaDe(
  lidas: AtividadeLida[],
  corpo: PerfilUsado,
): Array<{ kcal: number | null; metodo_calculo: MetodoCalculo | null }> {
  return lidas.map((a) => {
    if (a.duracao_min === null) return { kcal: null, metodo_calculo: null };
    return calcularKcal({ ...a, duracao_min: a.duracao_min }, corpo);
  });
}
