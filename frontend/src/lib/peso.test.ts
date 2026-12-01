import { describe, expect, it } from 'vitest';
import { dominioDoPeso, lerPeso } from './peso';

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

describe('dominioDoPeso', () => {
  it('usa quilos inteiros com folga de 1 kg', () => {
    expect(dominioDoPeso([80, 79.4])).toEqual([78, 81]);
    expect(dominioDoPeso([80])).toEqual([79, 81]);
    expect(dominioDoPeso([72.3, 90.8])).toEqual([71, 92]);
  });
});
