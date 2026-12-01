import { describe, expect, it } from 'vitest';
import type { AtividadeLida } from '../ai/parseAtividade.js';
import { atividadesCompletas, previaDe } from './atividadesEntrada.js';

const H = { peso_kg: 80, idade: 30, sexo: 'M', altura_cm: 180, tmb: 1780 } as const;
const lida = (p: Partial<AtividadeLida>): AtividadeLida => ({ tipo: 'corrida', nome: 'Corrida', duracao_min: 30, esforco: null, fc_media: null, distancia_km: null, kcal_aparelho: null, kcal_aparelho_ativas: null, ...p });

describe('atividadesEntrada', () => {
  it('completa só se todas têm duração', () => {
    expect(atividadesCompletas([lida({}), lida({ tipo: 'musculacao' })])).toBe(true);
    expect(atividadesCompletas([lida({}), lida({ duracao_min: null })])).toBe(false);
    expect(atividadesCompletas([])).toBe(false);
  });

  it('prévia deixa null onde falta duração', () => {
    expect(previaDe([lida({ fc_media: 150 }), lida({ duracao_min: null })], H)).toEqual([
      { kcal: 403.8, metodo_calculo: 'frequencia_cardiaca' },
      { kcal: null, metodo_calculo: null },
    ]);
  });
});
