import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErroApi, api, foiCancelada } from './api';

afterEach(() => vi.unstubAllGlobals());

describe('foiCancelada', () => {
  it('reconhece AbortError', () => {
    expect(foiCancelada(new DOMException('abortado', 'AbortError'))).toBe(true);
  });
  it('não confunde ErroApi nem outros valores com cancelamento', () => {
    expect(foiCancelada(new ErroApi('REDE_INDISPONIVEL', 'x', 0))).toBe(false);
    expect(foiCancelada(new Error('x'))).toBe(false);
    expect(foiCancelada(null)).toBe(false);
  });
});

describe('requisitar com signal', () => {
  it('repassa o signal ao fetch e relança o abort sem virar erro de rede', async () => {
    const fetchFalso = vi.fn((_url: string, init: RequestInit) =>
      Promise.reject(init.signal?.aborted ? new DOMException('abortado', 'AbortError') : new TypeError('rede')),
    );
    vi.stubGlobal('fetch', fetchFalso);
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
    const ctrl = new AbortController();
    ctrl.abort();
    const falha = await api.apagarAtividade('a1', ctrl.signal).catch((e: unknown) => e);
    expect(fetchFalso.mock.calls[0]?.[1].signal).toBe(ctrl.signal);
    expect(foiCancelada(falha)).toBe(true);
    expect(falha).not.toBeInstanceOf(ErroApi);
  });
  it('falha de rede sem abort continua REDE_INDISPONIVEL', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('rede'))));
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
    const falha = await api.apagarAtividade('a1').catch((e: unknown) => e);
    expect(falha).toBeInstanceOf(ErroApi);
    expect((falha as ErroApi).code).toBe('REDE_INDISPONIVEL');
  });
});
