import { describe, expect, it } from 'vitest';
import { avisoDeGravados } from './aviso';

const reg = (refeicao_nome: string, calorias_total: number) => ({ refeicao_nome, calorias_total });

describe('avisoDeGravados', () => {
  it('uma refeição: singular, nome em minúsculas e total', () => {
    expect(avisoDeGravados([reg('Almoço', 436)])).toBe('almoço registrado · 436 kcal');
  });

  it('duas refeições: "e" entre os nomes, plural e soma das kcal', () => {
    expect(avisoDeGravados([reg('Café da manhã', 230), reg('Almoço', 436)])).toBe(
      'café da manhã e almoço registrados · 666 kcal',
    );
  });

  it('três ou mais: vírgulas e "e" no último', () => {
    expect(avisoDeGravados([reg('Café da manhã', 100), reg('Almoço', 200), reg('Janta', 300.4)])).toBe(
      'café da manhã, almoço e janta registrados · 600 kcal',
    );
  });
});
