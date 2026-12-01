import { describe, expect, it } from 'vitest';
import { lerPeso } from './peso';

describe('lerPeso', () => {
  it('aceita vírgula e ponto', () => {
    expect(lerPeso('82,4')).toBe(82.4);
    expect(lerPeso(' 82.45 ')).toBe(82.5);
  });

  it('recusa lixo e fora de faixa', () => {
    expect(lerPeso('abc')).toBeNull();
    expect(lerPeso('0')).toBeNull();
    expect(lerPeso('401')).toBeNull();
    expect(lerPeso('')).toBeNull();
  });
});
