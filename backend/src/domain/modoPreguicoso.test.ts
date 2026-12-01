import { describe, expect, it, vi } from 'vitest';
import { gravarSePreguicoso } from './modoPreguicoso.js';

describe('gravarSePreguicoso', () => {
  it('preguiçoso + completa grava', async () => {
    const gravar = vi.fn(async () => 'ok');
    expect(await gravarSePreguicoso({ modo_preguicoso: true }, true, gravar)).toBe('ok');
    expect(gravar).toHaveBeenCalledOnce();
  });
  it('preguiçoso + incompleta não grava', async () => {
    const gravar = vi.fn(async () => 'ok');
    expect(await gravarSePreguicoso({ modo_preguicoso: true }, false, gravar)).toBeUndefined();
    expect(gravar).not.toHaveBeenCalled();
  });
  it('sem modo preguiçoso nunca grava', async () => {
    const gravar = vi.fn(async () => 'ok');
    expect(await gravarSePreguicoso({ modo_preguicoso: false }, true, gravar)).toBeUndefined();
    expect(gravar).not.toHaveBeenCalled();
  });
});
