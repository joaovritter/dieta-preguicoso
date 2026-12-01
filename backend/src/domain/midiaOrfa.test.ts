import { describe, expect, it } from 'vitest';
import { arquivosVencidos } from './midiaOrfa.js';

const agora = new Date('2026-06-30T12:00:00Z');
const diasAtras = (n: number) => new Date(agora.getTime() - n * 24 * 60 * 60 * 1000);

describe('arquivosVencidos', () => {
  it('devolve só os mais velhos que a janela', () => {
    const r = arquivosVencidos(
      [
        { nome: 'velho.jpg', mtime: diasAtras(31) },
        { nome: 'novo.jpg', mtime: diasAtras(2) },
        { nome: 'antigo.webm', mtime: diasAtras(400) },
      ],
      agora,
      30,
    );
    expect(r).toEqual(['velho.jpg', 'antigo.webm']);
  });

  it('exatamente na janela ainda não vence', () => {
    expect(arquivosVencidos([{ nome: 'a.jpg', mtime: diasAtras(30) }], agora, 30)).toEqual([]);
  });

  it('lista vazia', () => {
    expect(arquivosVencidos([], agora, 30)).toEqual([]);
  });
});
