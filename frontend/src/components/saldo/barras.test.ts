import { describe, expect, it } from 'vitest';
import { saldoNaDirecao, segmentosGasto } from './barras';

describe('segmentosGasto', () => {
  it('gasto maior que comido', () => {
    expect(segmentosGasto(2050, [{ id: 'a', kcal: 380 }, { id: 'b', kcal: 340 }], 1850)).toEqual({
      escala: 2770, base: 74, atividades: [{ id: 'a', pct: 13.7 }, { id: 'b', pct: 12.3 }], comeuPct: 66.8, passou: false,
    });
  });

  it('comeu mais que gastou: escala é o comido e marca passou', () => {
    const r = segmentosGasto(2000, [], 2500);
    expect(r).toMatchObject({ escala: 2500, base: 80, comeuPct: 100, passou: true });
  });
});

describe('saldoNaDirecao', () => {
  it('segue o objetivo do perfil', () => {
    expect(saldoNaDirecao(-300, 'perder_peso')).toBe(true);
    expect(saldoNaDirecao(300, 'perder_peso')).toBe(false);
    expect(saldoNaDirecao(300, 'ganhar_massa')).toBe(true);
    expect(saldoNaDirecao(-300, 'ganhar_massa')).toBe(false);
    expect(saldoNaDirecao(-150, 'manter')).toBe(true);
    expect(saldoNaDirecao(151, 'manter')).toBe(false);
  });
});
