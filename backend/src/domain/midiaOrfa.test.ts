import { describe, expect, it } from 'vitest';
import { arquivosVencidos, ehNomeDeUpload } from './midiaOrfa.js';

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

describe('ehNomeDeUpload', () => {
  it('aceita <uuid>.<ext>', () => {
    expect(ehNomeDeUpload('3f2b8c1e-9a4d-4e7b-8c21-0d5e6f7a8b9c.jpg')).toBe(true);
    expect(ehNomeDeUpload('3f2b8c1e-9a4d-4e7b-8c21-0d5e6f7a8b9c.webm')).toBe(true);
  });

  it('recusa o que o upload nao gera', () => {
    for (const nome of [
      '.gitkeep',
      '.DS_Store',
      'foto.jpg',
      'README',
      '3f2b8c1e-9a4d-4e7b-8c21-0d5e6f7a8b9c',
      '3f2b8c1e-9a4d-4e7b-8c21-0d5e6f7a8b9c.',
      '.3f2b8c1e-9a4d-4e7b-8c21-0d5e6f7a8b9c.jpg',
      '3f2b8c1e-9a4d-4e7b-8c21-0d5e6f7a8b9c.jpg.bak',
      'sub/3f2b8c1e-9a4d-4e7b-8c21-0d5e6f7a8b9c.jpg',
      '',
    ]) {
      expect(ehNomeDeUpload(nome), nome).toBe(false);
    }
  });
});
