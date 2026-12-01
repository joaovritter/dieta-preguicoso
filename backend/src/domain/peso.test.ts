import { describe, expect, it } from 'vitest';
import { pesoDoDia } from './peso.js';

const p = (peso_kg: number, iso: string) => ({ peso_kg, registrado_em: new Date(iso) });
const pontos = [p(84, '2026-10-01T12:00:00Z'), p(82.4, '2026-11-20T02:50:00Z')];

describe('pesoDoDia', () => {
  // 2026-11-19 23:50 em America/Sao_Paulo = 2026-11-20T02:50Z; fim do dia 19 local = 2026-11-20T03:00Z
  it('pesagem às 23:50 local vale para aquele dia', () => {
    expect(pesoDoDia(pontos, new Date('2026-11-20T03:00:00Z'), 80)).toBe(82.4);
  });
  it('dia anterior à pesagem usa o ponto anterior', () => {
    expect(pesoDoDia(pontos, new Date('2026-11-19T03:00:00Z'), 80)).toBe(84);
  });
  it('dia antes do primeiro ponto usa o primeiro ponto', () => {
    expect(pesoDoDia(pontos, new Date('2026-09-01T03:00:00Z'), 80)).toBe(84);
  });
  it('sem pontos usa o peso atual', () => {
    expect(pesoDoDia([], new Date('2026-11-20T03:00:00Z'), 80)).toBe(80);
    expect(pesoDoDia([], new Date('2026-11-20T03:00:00Z'), null)).toBeNull();
  });
  it('ignora a ordem de entrada', () => {
    expect(pesoDoDia([...pontos].reverse(), new Date('2026-11-20T03:00:00Z'), 80)).toBe(82.4);
  });
});
