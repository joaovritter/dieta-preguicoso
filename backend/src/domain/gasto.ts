import { CATALOGO, type SlugAtividade } from './catalogoAtividades.js';
import { arredondar, tmbMifflin } from './nutricao.js';
import type { Sexo } from './tipos.js';

export type MetodoCalculo = 'aparelho' | 'frequencia_cardiaca' | 'met';

export interface PerfilUsado {
  peso_kg: number;
  idade: number;
  sexo: Sexo;
  altura_cm: number;
  tmb: number;
}

export interface DadosAtividade {
  tipo: SlugAtividade;
  duracao_min: number;
  esforco: number | null;
  fc_media: number | null;
  kcal_aparelho: number | null;
  kcal_aparelho_ativas: boolean | null;
}

const FATOR_BASE_DIA = 1.2;
const KJ_POR_KCAL = 4.184;

/** Perfil + peso do dia; `null` quando falta algum dado para calcular a TMB. */
export function perfilUsadoDe(
  p: { sexo: Sexo | null; idade: number | null; altura_cm: number | null },
  pesoKg: number | null,
): PerfilUsado | null {
  const tmb = tmbMifflin({ sexo: p.sexo, idade: p.idade, peso_kg: pesoKg, altura_cm: p.altura_cm });
  if (tmb === null || !p.sexo || !p.idade || !pesoKg || !p.altura_cm) return null;
  return { peso_kg: pesoKg, idade: p.idade, sexo: p.sexo, altura_cm: p.altura_cm, tmb };
}

export function intensidade(esforco: number | null): 'leve' | 'moderado' | 'vigoroso' {
  if (esforco === null) return 'moderado';
  if (esforco <= 3) return 'leve';
  if (esforco <= 6) return 'moderado';
  return 'vigoroso';
}

/** Keytel et al. 2005 (kJ/min convertido para kcal/min). */
function keytelKcalPorMin(fc: number, c: PerfilUsado): number {
  const kj =
    c.sexo === 'M'
      ? -55.0969 + 0.6309 * fc + 0.1988 * c.peso_kg + 0.2017 * c.idade
      : -20.4022 + 0.4472 * fc - 0.1263 * c.peso_kg + 0.074 * c.idade;
  return kj / KJ_POR_KCAL;
}

/** Gasto líquido (acima do repouso) da atividade: aparelho, depois FC (só cardio contínuo), depois MET. */
export function calcularKcal(
  a: DadosAtividade,
  corpo: PerfilUsado,
): { kcal: number; metodo_calculo: MetodoCalculo } {
  const repousoPorMin = corpo.tmb / 1440;
  const pronto = (kcal: number, metodo_calculo: MetodoCalculo) => ({
    kcal: Math.max(arredondar(kcal), 0),
    metodo_calculo,
  });

  if (a.kcal_aparelho !== null) {
    const liquido =
      a.kcal_aparelho_ativas === true
        ? a.kcal_aparelho
        : a.kcal_aparelho - repousoPorMin * a.duracao_min;
    return pronto(liquido, 'aparelho');
  }

  const cat = CATALOGO[a.tipo];
  if (a.fc_media !== null && cat.categoria === 'cardio_continuo') {
    const liquido = (keytelKcalPorMin(a.fc_media, corpo) - repousoPorMin) * a.duracao_min;
    return pronto(liquido, 'frequencia_cardiaca');
  }

  const met = cat.met[intensidade(a.esforco)];
  const liquido = ((met * 3.5 * corpo.peso_kg) / 200 - repousoPorMin) * a.duracao_min;
  return pronto(liquido, 'met');
}

/** Base do dia = TMB × 1,2 (sem contar as atividades registradas). */
export function baseDoDia(tmb: number): number {
  return arredondar(tmb * FATOR_BASE_DIA);
}

export function montarSaldo(
  comeu: number,
  baseKcal: number | null,
  kcalAtividades: number[],
): { gasto_atividades: number; gasto_total: number | null; saldo: number | null } {
  const gasto_atividades = arredondar(kcalAtividades.reduce((s, k) => s + k, 0));
  if (baseKcal === null) return { gasto_atividades, gasto_total: null, saldo: null };
  const gasto_total = arredondar(baseKcal + gasto_atividades);
  return { gasto_atividades, gasto_total, saldo: arredondar(comeu - gasto_total) };
}
