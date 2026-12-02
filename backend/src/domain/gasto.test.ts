import { describe, expect, it } from 'vitest';
import { CATALOGO, slugOuGenerico } from './catalogoAtividades.js';
import {
  baseDoDia,
  calcularKcal,
  intensidade,
  montarSaldo,
  perfilUsadoDe,
  type DadosAtividade,
} from './gasto.js';
import { arredondar, tmbMifflin } from './nutricao.js';

const H = { peso_kg: 80, idade: 30, sexo: 'M', altura_cm: 180, tmb: 1780 } as const;
const F = { peso_kg: 62, idade: 28, sexo: 'F', altura_cm: 165, tmb: 1350.25 } as const;
const ativ = (p: Partial<DadosAtividade>): DadosAtividade => ({
  tipo: 'corrida',
  duracao_min: 30,
  esforco: null,
  fc_media: null,
  kcal_aparelho: null,
  kcal_aparelho_ativas: null,
  ...p,
});

describe('gasto', () => {
  it('tmbMifflin igual à de calcularMetas', () => {
    expect(tmbMifflin({ sexo: 'M', idade: 30, peso_kg: 80, altura_cm: 180 })).toBe(1780);
  });
  it('base = TMB × 1,2', () => {
    expect(baseDoDia(1780)).toBe(2136);
    expect(baseDoDia(1350.25)).toBe(1620.3);
  });
  it('perfil incompleto → null', () => {
    expect(perfilUsadoDe({ sexo: 'M', idade: null, altura_cm: 180 }, 80)).toBeNull();
    expect(perfilUsadoDe({ sexo: 'M', idade: 30, altura_cm: 180 }, null)).toBeNull();
  });
  it('perfil completo traz a TMB', () => {
    expect(perfilUsadoDe({ sexo: 'M', idade: 30, altura_cm: 180 }, 80)).toEqual(H);
  });
  it('aparelho com kcal ativas entra direto', () => {
    expect(calcularKcal(ativ({ kcal_aparelho: 500, kcal_aparelho_ativas: true }), H)).toEqual({
      kcal: 500,
      metodo_calculo: 'aparelho',
    });
  });
  it('aparelho total desconta o repouso do período', () => {
    expect(calcularKcal(ativ({ kcal_aparelho: 500, kcal_aparelho_ativas: false }), H)).toEqual({
      kcal: 462.9,
      metodo_calculo: 'aparelho',
    });
  });
  it('editar a duração de atividade do aparelho continua no aparelho', () => {
    expect(
      calcularKcal(
        ativ({ duracao_min: 45, kcal_aparelho: 500, kcal_aparelho_ativas: null, fc_media: 150 }),
        H,
      ),
    ).toEqual({ kcal: 444.4, metodo_calculo: 'aparelho' });
  });
  it('Keytel homem, FC 150, 30 min', () => {
    expect(calcularKcal(ativ({ fc_media: 150 }), H)).toEqual({
      kcal: 403.8,
      metodo_calculo: 'frequencia_cardiaca',
    });
  });
  it('Keytel mulher, FC 150, 30 min', () => {
    expect(calcularKcal(ativ({ fc_media: 150 }), F)).toEqual({
      kcal: 265.3,
      metodo_calculo: 'frequencia_cardiaca',
    });
  });
  it('FC em musculação cai em MET', () => {
    expect(calcularKcal(ativ({ tipo: 'musculacao', fc_media: 150 }), H).metodo_calculo).toBe('met');
  });
  it('MET: (MET × 3,5 × peso/200 − TMB/1440) × min', () => {
    const met = CATALOGO.corrida.met.moderado;
    expect(calcularKcal(ativ({ duracao_min: 60 }), H).kcal).toBe(
      arredondar(((met * 3.5 * 80) / 200 - 1780 / 1440) * 60),
    );
  });
  it('MET: valor literal da corrida moderada, 60 min (9,3 MET)', () => {
    // (9,3 × 3,5 × 80/200 − 1780/1440) × 60 = 707,03
    expect(calcularKcal(ativ({ duracao_min: 60, esforco: null }), H)).toEqual({
      kcal: 707.0,
      metodo_calculo: 'met',
    });
  });
  it('esforço escolhe o MET dentro de calcularKcal', () => {
    // leve 7,5: (7,5 × 1,4 − 1780/1440) × 30 = 277,9; vigoroso 11,8: (11,8 × 1,4 − 1780/1440) × 30 = 458,5
    expect(calcularKcal(ativ({ esforco: 2 }), H)).toEqual({ kcal: 277.9, metodo_calculo: 'met' });
    expect(calcularKcal(ativ({ esforco: 8 }), H)).toEqual({ kcal: 458.5, metodo_calculo: 'met' });
  });
  it('intensidade pelo esforço', () => {
    expect([0, 4, 5, 6, 7, 10, null].map(intensidade)).toEqual([
      'leve',
      'leve',
      'moderado',
      'moderado',
      'vigoroso',
      'vigoroso',
      'moderado',
    ]);
  });
  it('caso real: homem 90 kg, 22 anos, musculação 45 min esforço 7', () => {
    const corpo = { peso_kg: 90, idade: 22, sexo: 'M', altura_cm: 180, tmb: 1920 } as const;
    // (5,0 × 3,5 × 90/200 − 1920/1440) × 45 = 294,4
    expect(calcularKcal(ativ({ tipo: 'musculacao', duracao_min: 45, esforco: 7 }), corpo)).toEqual({
      kcal: 294.4,
      metodo_calculo: 'met',
    });
    // FCmáx 192,6 → limiar 109,8; FC 100 abaixo: MET moderado 3,8 → (3,8 × 1,575 − 1,3333) × 30 = 139,6
    expect(calcularKcal(ativ({ tipo: 'caminhada', fc_media: 100 }), corpo)).toEqual({
      kcal: 139.6,
      metodo_calculo: 'met',
    });
  });
  it('FC no limiar (57% da FCmáx de Tanaka) usa Keytel; logo abaixo cai em MET', () => {
    // idade 30: FCmáx 187 → limiar 106,59
    expect(calcularKcal(ativ({ fc_media: 107 }), H).metodo_calculo).toBe('frequencia_cardiaca');
    expect(calcularKcal(ativ({ fc_media: 106 }), H).metodo_calculo).toBe('met');
  });
  it('FC muito alta é limitada ao líquido do MET vigoroso', () => {
    // corrida vigoroso 11,8: (11,8 × 1,4 − 1780/1440) × 30 = 458,5
    expect(calcularKcal(ativ({ fc_media: 200 }), H)).toEqual({
      kcal: 458.5,
      metodo_calculo: 'frequencia_cardiaca',
    });
  });
  it('catálogo traz esteira, hyrox e escada simulada', () => {
    expect(CATALOGO.esteira).toMatchObject({ categoria: 'cardio_continuo', met: { leve: 3.0, moderado: 3.8, vigoroso: 5.8 } });
    expect(CATALOGO.hyrox).toMatchObject({ categoria: 'intermitente', met: { leve: 6.5, moderado: 8.5, vigoroso: 10.5 } });
    expect(CATALOGO.escada_simulada).toMatchObject({ categoria: 'cardio_continuo', met: { leve: 6.8, moderado: 9.3, vigoroso: 9.3 } });
    expect(slugOuGenerico('hyrox')).toBe('hyrox');
  });
  it('nunca negativo', () => {
    expect(calcularKcal(ativ({ kcal_aparelho: 20, kcal_aparelho_ativas: false }), H).kcal).toBe(0);
  });
  it('saldo do dia', () => {
    expect(montarSaldo(1850, 2050, [380, 340])).toEqual({
      gasto_atividades: 720,
      gasto_total: 2770,
      saldo: -920,
    });
    expect(montarSaldo(1850, null, [380])).toEqual({
      gasto_atividades: 380,
      gasto_total: null,
      saldo: null,
    });
  });
  it('slug desconhecido vira genérico', () => {
    expect(slugOuGenerico('quidditch')).toBe('exercicio_generico');
  });
});
