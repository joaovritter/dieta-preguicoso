import type { AtividadeLida } from '../ai/parseAtividade.js';
import { calcularKcal, type DadosAtividade, type MetodoCalculo, type PerfilUsado } from './gasto.js';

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

/** Atividade salva + campos parciais do cliente (PATCH/prévia): `undefined` mantém o salvo, `null` limpa. */
export function mesclarAtividade(
  salva: DadosAtividade,
  campos: Partial<Omit<DadosAtividade, 'duracao_min'>> & { duracao_min?: number | undefined },
): DadosAtividade {
  return {
    tipo: campos.tipo ?? salva.tipo,
    duracao_min: campos.duracao_min ?? salva.duracao_min,
    esforco: campos.esforco === undefined ? salva.esforco : campos.esforco,
    fc_media: campos.fc_media === undefined ? salva.fc_media : campos.fc_media,
    kcal_aparelho: campos.kcal_aparelho === undefined ? salva.kcal_aparelho : campos.kcal_aparelho,
    kcal_aparelho_ativas:
      campos.kcal_aparelho_ativas === undefined ? salva.kcal_aparelho_ativas : campos.kcal_aparelho_ativas,
  };
}
