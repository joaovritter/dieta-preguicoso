import { describe, expect, it } from 'vitest';
import { aplicarRascunho, linhaVazia, lerNumero, rascunhoDe, montarConfirmacao, montarPrevia, paraEntrada, podeConfirmar } from './atividadeForm';

const corrida = { ...linhaVazia(), tipo: 'corrida', nome: 'corrida', duracao_min: 30, kcal_aparelho: 300, kcal_aparelho_ativas: true };

describe('atividadeForm', () => {
  it('linha sem duração não vira entrada nem confirma', () => {
    expect(paraEntrada(linhaVazia())).toBeNull();
    expect(podeConfirmar([corrida, linhaVazia()])).toBe(false);
    expect(montarConfirmacao([corrida, linhaVazia()])).toBeNull();
    expect(podeConfirmar([])).toBe(false);
  });

  it('prévia só leva linhas com duração e guarda o índice de origem', () => {
    const { indices, atividades } = montarPrevia([linhaVazia(), corrida]);
    expect(indices).toEqual([1]);
    expect(atividades).toHaveLength(1);
    expect(atividades[0]?.tipo).toBe('corrida');
  });

  it('preserva kcal_aparelho da leitura da IA', () => {
    const [a] = montarConfirmacao([corrida]) ?? [];
    expect(a?.kcal_aparelho).toBe(300);
    expect(a?.kcal_aparelho_ativas).toBe(true);
  });

  it('kcal do aparelho digitado vira número; vazio ou fora da faixa vira null', () => {
    const r = rascunhoDe(corrida);
    expect(r.kcal_aparelho).toBe('300');
    expect(paraEntrada(aplicarRascunho(corrida, { ...r, kcal_aparelho: '312,5' }))?.kcal_aparelho).toBe(312.5);
    expect(paraEntrada(aplicarRascunho(corrida, { ...r, kcal_aparelho: '' }))?.kcal_aparelho).toBeNull();
    expect(paraEntrada(aplicarRascunho(corrida, { ...r, kcal_aparelho: '-1' }))?.kcal_aparelho).toBeNull();
    expect(paraEntrada(aplicarRascunho(corrida, { ...r, kcal_aparelho: '1000000' }))?.kcal_aparelho).toBeNull();
  });

  it('descarta valores fora da faixa e completa nome vazio', () => {
    const e = paraEntrada({ ...corrida, nome: ' ', esforco: 11, fc_media: 20, distancia_km: 0 });
    expect(e).toMatchObject({ nome: 'corrida', esforco: null, fc_media: null, distancia_km: null });
  });

  it('duração fracionária ou acima de 1440 é inválida', () => {
    expect(paraEntrada({ ...corrida, duracao_min: 30.5 })).toBeNull();
    expect(paraEntrada({ ...corrida, duracao_min: 1441 })).toBeNull();
  });

  it('lerNumero aceita vírgula e vazio vira null', () => {
    expect(lerNumero('5,5')).toBe(5.5);
    expect(lerNumero('')).toBeNull();
    expect(lerNumero('abc')).toBeNull();
  });

  it('rascunho intermediário "5," é mantido como texto e só vira número no payload', () => {
    const base = { ...corrida, duracao_min: 30 };
    const r = { ...rascunhoDe(base), distancia_km: '5,' };
    expect(r.distancia_km).toBe('5,');
    expect(paraEntrada(aplicarRascunho(base, r))?.distancia_km).toBe(5);
    expect(paraEntrada(aplicarRascunho(base, { ...r, distancia_km: '5,2' }))?.distancia_km).toBe(5.2);
  });

  it('rascunho vazio de duração deixa a linha inválida', () => {
    const r = { ...rascunhoDe(corrida), duracao_min: '' };
    expect(podeConfirmar([aplicarRascunho(corrida, r)])).toBe(false);
  });
});
