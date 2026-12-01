import { describe, expect, it } from 'vitest';
import type { Atividade } from '../../lib/types';
import { camposAlterados, diaNoFuso, formDe, textoDaOrigem, textoDoMetodo, voltarParaSaldo } from './detalheAtividade';

const base: Atividade = {
  id: 'a', tipo: 'corrida', nome: 'corrida', origem: 'texto', duracao_min: 30, esforco: 7, fc_media: null,
  distancia_km: 5, kcal_aparelho: null, kcal_aparelho_ativas: null, kcal: 300, metodo_calculo: 'met',
  realizada_em: '2026-11-30T01:30:00.000Z', entrada_id: 'e',
};

describe('textos', () => {
  it('método e origem', () => {
    expect(textoDoMetodo('frequencia_cardiaca')).toBe('pela frequência cardíaca média (Keytel 2005)');
    expect(textoDoMetodo('met')).toBe('pela tabela de esforço (Compendium 2024)');
    expect(textoDoMetodo('aparelho')).toBe('pelo seu aparelho');
    expect(textoDaOrigem('foto')).toBe('registrada por print');
    expect(textoDaOrigem('audio')).toBe('registrada por áudio');
    expect(textoDaOrigem('texto')).toBe('registrada por texto');
  });
});

describe('voltarParaSaldo', () => {
  it('usa o dia no fuso do perfil', () => {
    expect(diaNoFuso(base.realizada_em, 'America/Sao_Paulo')).toBe('2026-11-29');
    expect(voltarParaSaldo(base.realizada_em, 'UTC')).toBe('/saldo?data=2026-11-30');
  });
});

describe('camposAlterados: kcal do aparelho', () => {
  const comAparelho: Atividade = { ...base, kcal_aparelho: 312, kcal_aparelho_ativas: false };
  it('só envia o que mudou', () => {
    const f = formDe(comAparelho);
    expect(camposAlterados(comAparelho, f).campos).toEqual({});
    expect(camposAlterados(comAparelho, { ...f, texto: { ...f.texto, kcal_aparelho: '300,5' } }).campos).toEqual({ kcal_aparelho: 300.5 });
    expect(camposAlterados(comAparelho, { ...f, ativas: true }).campos).toEqual({ kcal_aparelho_ativas: true });
  });
  it('vazio limpa (null) e fora da faixa é inválido', () => {
    const f = formDe(comAparelho);
    expect(camposAlterados(comAparelho, { ...f, texto: { ...f.texto, kcal_aparelho: '' } }).campos).toEqual({ kcal_aparelho: null });
    expect(camposAlterados(comAparelho, { ...f, texto: { ...f.texto, kcal_aparelho: '-5' } }).invalido).toBe(true);
    expect(camposAlterados(comAparelho, { ...f, texto: { ...f.texto, kcal_aparelho: '1000000' } }).invalido).toBe(true);
  });
});

describe('camposAlterados', () => {
  it('sem mudança: nada a enviar', () => {
    expect(camposAlterados(base, formDe(base))).toEqual({ campos: {}, invalido: false });
  });
  it('envia só o que mudou, com decimal e limpeza para null', () => {
    const f = formDe(base);
    f.texto.duracao_min = '45';
    f.texto.distancia_km = '5,5';
    f.texto.esforco = '';
    expect(camposAlterados(base, f)).toEqual({ campos: { duracao_min: 45, distancia_km: 5.5, esforco: null }, invalido: false });
  });
  it('fora da faixa é inválido', () => {
    for (const [campo, valor] of [['duracao_min', ''], ['duracao_min', '1441'], ['esforco', '11'], ['fc_media', '30'], ['distancia_km', '0']] as const) {
      const f = formDe(base);
      f.texto[campo] = valor;
      expect(camposAlterados(base, f).invalido).toBe(true);
    }
  });
  it('texto não numérico é inválido e não apaga o valor gravado', () => {
    const comFc: Atividade = { ...base, fc_media: 150 };
    for (const campo of ['fc_media', 'esforco', 'duracao_min'] as const) {
      const f = formDe(comFc);
      f.texto[campo] = '150bpm';
      const r = camposAlterados(comFc, f);
      expect(r.invalido).toBe(true);
      expect(r.campos[campo]).toBeUndefined();
    }
  });
  it('nome vazio é inválido; troca de tipo entra', () => {
    const f = formDe(base);
    f.nome = '  ';
    expect(camposAlterados(base, f).invalido).toBe(true);
    const g = formDe(base);
    g.tipo = 'bike';
    expect(camposAlterados(base, g).campos).toEqual({ tipo: 'bike' });
  });
});
