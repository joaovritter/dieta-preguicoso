import { describe, expect, it } from 'vitest';
import { aplicarRascunho, camposForaDaFaixa, errosDoRascunho, errosVisiveis, linhaVazia, lerNumero, rascunhoDe, montarConfirmacao, montarPrevia, paraEntrada, paraPrevia, podeConfirmar } from './atividadeForm';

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

  it('kcal do aparelho digitado vira número; vazio vira null; fora da faixa invalida a linha', () => {
    const r = rascunhoDe(corrida);
    expect(r.kcal_aparelho).toBe('300');
    expect(paraEntrada(aplicarRascunho(corrida, { ...r, kcal_aparelho: '312,5' }))?.kcal_aparelho).toBe(312.5);
    expect(paraEntrada(aplicarRascunho(corrida, { ...r, kcal_aparelho: '' }))?.kcal_aparelho).toBeNull();
    expect(paraEntrada(aplicarRascunho(corrida, { ...r, kcal_aparelho: '-1' }))).toBeNull();
    expect(paraEntrada(aplicarRascunho(corrida, { ...r, kcal_aparelho: '1000000' }))).toBeNull();
  });

  it('completa nome vazio; valores fora da faixa não viram null calado, a linha fica sem entrada', () => {
    expect(paraEntrada({ ...corrida, nome: ' ' })?.nome).toBe('corrida');
    for (const parcial of [{ esforco: 11 }, { esforco: 5.5 }, { fc_media: 20 }, { fc_media: 231 }, { distancia_km: 0 }, { distancia_km: 10000 }]) {
      const l = { ...corrida, ...parcial };
      expect(paraEntrada(l)).toBeNull();
      expect(podeConfirmar([l])).toBe(false);
      expect(montarConfirmacao([l])).toBeNull();
      // distância inválida não tira a linha da prévia (vai null); os demais campos sim
      expect(montarPrevia([l]).atividades).toHaveLength('distancia_km' in parcial ? 1 : 0);
    }
    expect(paraEntrada({ ...corrida, esforco: 0, fc_media: 40, distancia_km: 0.5 })).not.toBeNull();
  });

  it('camposForaDaFaixa lista só os preenchidos fora da faixa', () => {
    expect(camposForaDaFaixa(corrida)).toEqual([]);
    expect(camposForaDaFaixa({ ...corrida, esforco: 15, fc_media: 30, distancia_km: 0, kcal_aparelho: -1, duracao_min: 2000 })).toEqual([
      'duracao_min', 'esforco', 'fc_media', 'distancia_km', 'kcal_aparelho',
    ]);
    expect(camposForaDaFaixa(linhaVazia())).toEqual([]);
  });

  it('errosDoRascunho dá a faixa por campo e pede a duração vazia', () => {
    const r = rascunhoDe(linhaVazia());
    expect(errosDoRascunho(r)).toEqual({ duracao_min: 'informe a duração' });
    expect(errosDoRascunho({ ...r, duracao_min: '30', esforco: '15', fc_media: '300' })).toEqual({
      esforco: 'inteiro de 0 a 10',
      fc_media: 'inteiro de 40 a 230',
    });
    expect(errosDoRascunho({ ...r, duracao_min: '1441' })).toEqual({ duracao_min: 'inteiro de 1 a 1440' });
    expect(errosDoRascunho({ ...r, duracao_min: '30' })).toEqual({});
  });

  it('texto não numérico é "só números" e bloqueia prévia e confirmação', () => {
    const r = { ...rascunhoDe(linhaVazia()), duracao_min: '30', fc_media: '150bpm', esforco: 'abc' };
    expect(errosDoRascunho(r)).toEqual({ fc_media: 'só números', esforco: 'só números' });
    expect(errosDoRascunho({ ...r, duracao_min: 'x' }).duracao_min).toBe('só números');
    const l = aplicarRascunho(corrida, r);
    expect(paraEntrada(l)).toBeNull();
    expect(podeConfirmar([l])).toBe(false);
    expect(montarPrevia([l, corrida]).indices).toEqual([1]);
  });

  it('não inteiro em campo inteiro mostra "inteiro de ..."', () => {
    const r = { ...rascunhoDe(linhaVazia()), duracao_min: '30', esforco: '5,5' };
    expect(errosDoRascunho(r)).toEqual({ esforco: 'inteiro de 0 a 10' });
  });

  it('errosVisiveis só mostra campo tocado, após tentativa, ou duração vazia', () => {
    const r = { ...rascunhoDe(linhaVazia()), fc_media: '1' };
    expect(errosVisiveis(r, [], false)).toEqual({ duracao_min: 'informe a duração' });
    expect(errosVisiveis(r, ['fc_media'], false)).toEqual({ duracao_min: 'informe a duração', fc_media: 'inteiro de 40 a 230' });
    expect(errosVisiveis({ ...r, duracao_min: '30' }, [], true)).toEqual({ fc_media: 'inteiro de 40 a 230' });
    expect(errosVisiveis({ ...r, duracao_min: '30' }, [], false)).toEqual({});
  });

  it('hexadecimal e notação científica são "só números"; distância mínima 0,01', () => {
    expect(lerNumero('0x64')).toBeNull();
    expect(lerNumero('1e2')).toBeNull();
    expect(lerNumero('5,')).toBe(5);
    expect(lerNumero(',5')).toBe(0.5);
    expect(lerNumero('.5')).toBe(0.5);
    expect(lerNumero('.')).toBeNull();
    const r = { ...rascunhoDe(linhaVazia()), duracao_min: '30' };
    expect(errosDoRascunho({ ...r, fc_media: '0x64' })).toEqual({ fc_media: 'só números' });
    expect(errosDoRascunho({ ...r, distancia_km: '1e2' })).toEqual({ distancia_km: 'só números' });
    expect(errosDoRascunho({ ...r, distancia_km: '0,001' })).toEqual({ distancia_km: 'de 0,01 a 9999,99' });
    expect(errosDoRascunho({ ...r, distancia_km: '0,01' })).toEqual({});
  });

  it('ponto com 3 dígitos é ambíguo; os demais decimais seguem válidos', () => {
    for (const t of ['1.200', '1.500', ' 2.000 ']) expect(lerNumero(t)).toBeNull();
    expect(lerNumero('1.5')).toBe(1.5);
    expect(lerNumero('1,5')).toBe(1.5);
    expect(lerNumero('1,200')).toBe(1.2);
    expect(lerNumero('1.2345')).toBe(1.2345);
    const r = { ...rascunhoDe(linhaVazia()), duracao_min: '30' };
    expect(errosDoRascunho({ ...r, distancia_km: '1.200' })).toEqual({ distancia_km: 'use vírgula para decimais (ex.: 1,5)' });
    expect(errosDoRascunho({ ...r, distancia_km: '1.2x' })).toEqual({ distancia_km: 'só números' });
  });

  it('prévia ignora distância inválida (vai null) mas confirmar não', () => {
    const ruim = { ...corrida, distancia_km: NaN };
    expect(paraEntrada(ruim)).toBeNull();
    expect(paraPrevia(ruim)).toMatchObject({ distancia_km: null, duracao_min: 30 });
    expect(paraPrevia({ ...corrida, distancia_km: 5 })).toMatchObject({ distancia_km: 5 });
    expect(paraPrevia({ ...corrida, fc_media: 300 })).toBeNull();
    expect(montarPrevia([ruim]).indices).toEqual([0]);
    expect(podeConfirmar([ruim])).toBe(false);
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
