import { describe, expect, it } from 'vitest';
import { atividadeEntradaSchema, parsearAtividades, parsearAtividadesAudio, parsearAtividadesVisao } from './parseAtividade.js';
import { AppError } from '../lib/erros.js';

describe('parsearAtividades', () => {
  it('lê distancia com decimal inicial', () => {
    const [a] = parsearAtividades('{"atividades":[{"tipo":"corrida","nome":"x","distancia_km":".5 km"}]}');
    expect(a.distancia_km).toBe(0.5);
  });

  it('lê várias atividades', () => {
    const r = parsearAtividades('{"atividades":[{"tipo":"musculacao","nome":"Musculação","duracao_min":60,"esforco":7},{"tipo":"corrida","nome":"Corrida","duracao_min":30,"fc_media":152}]}');
    expect(r).toHaveLength(2);
    expect(r[1]).toMatchObject({ tipo: 'corrida', duracao_min: 30, fc_media: 152, esforco: null, kcal_aparelho: null });
  });
  it('fora de faixa vira null, não erro', () => {
    const [a] = parsearAtividades('{"atividades":[{"tipo":"corrida","nome":"x","duracao_min":0,"esforco":15,"fc_media":400,"distancia_km":-1}]}');
    expect(a).toMatchObject({ duracao_min: null, esforco: null, fc_media: null, distancia_km: null });
  });
  it('número como string com unidade', () => {
    const [a] = parsearAtividades('{"atividades":[{"tipo":"corrida","nome":"x","duracao_min":"30 min","kcal_aparelho":"312 kcal"}]}');
    expect(a).toMatchObject({ duracao_min: 30, kcal_aparelho: 312 });
  });
  it('slug da IA em maiúsculas é normalizado', () => {
    expect(parsearAtividades('{"atividades":[{"tipo":" Corrida ","nome":"x","duracao_min":30}]}')[0]?.tipo).toBe('corrida');
  });
  it('slug desconhecido vira exercicio_generico', () => {
    expect(parsearAtividades('{"atividades":[{"tipo":"quidditch","nome":"Quidditch","duracao_min":40}]}')[0].tipo).toBe('exercicio_generico');
  });
  it('lista vazia é válida', () => { expect(parsearAtividades('{"atividades":[]}')).toEqual([]); });
  it('lixo vira IA_RESPOSTA_INVALIDA', () => {
    expect(() => parsearAtividades('não sei')).toThrow(AppError);
  });
  it('nome vazio cai no nome do catálogo e limita em 120', () => {
    const [a, b] = parsearAtividades(JSON.stringify({ atividades: [
      { tipo: 'corrida', nome: '  ', duracao_min: 30 },
      { tipo: 'corrida', nome: 'x'.repeat(200), duracao_min: 30 },
    ] }));
    expect(a.nome).toBe('corrida');
    expect(b.nome).toHaveLength(120);
  });
  it('kcal_aparelho_ativas só aceita booleano', () => {
    const r = parsearAtividades('{"atividades":[{"tipo":"corrida","nome":"x","kcal_aparelho_ativas":true},{"tipo":"corrida","nome":"x","kcal_aparelho_ativas":"sim"}]}');
    expect(r[0].kcal_aparelho_ativas).toBe(true);
    expect(r[1].kcal_aparelho_ativas).toBeNull();
  });
  it('limita a 20 atividades', () => {
    const itens = Array.from({ length: 25 }, () => ({ tipo: 'corrida', nome: 'x', duracao_min: 10 }));
    expect(parsearAtividades(JSON.stringify({ atividades: itens }))).toHaveLength(20);
  });
});

describe('colunas', () => {
  it('fc_media da IA é arredondada para inteiro', () => {
    expect(parsearAtividades('{"atividades":[{"tipo":"corrida","nome":"x","fc_media":151.6}]}')[0].fc_media).toBe(152);
  });
  it('distância e kcal acima do teto das colunas viram null', () => {
    const [a] = parsearAtividades('{"atividades":[{"tipo":"corrida","nome":"x","distancia_km":10000,"kcal_aparelho":1000000}]}');
    expect(a).toMatchObject({ distancia_km: null, kcal_aparelho: null });
    expect(parsearAtividades('{"atividades":[{"tipo":"corrida","nome":"x","distancia_km":0.001}]}')[0].distancia_km).toBeNull();
    expect(parsearAtividades('{"atividades":[{"tipo":"corrida","nome":"x","distancia_km":0.01}]}')[0].distancia_km).toBe(0.01);
  });
  it('schema rejeita fc_media fracionada e distância acima do teto', () => {
    const base = { tipo: 'corrida', nome: 'x', duracao_min: 30 };
    expect(atividadeEntradaSchema.safeParse({ ...base, fc_media: 150.5 }).success).toBe(false);
    expect(atividadeEntradaSchema.safeParse({ ...base, distancia_km: 10000 }).success).toBe(false);
  });
});

describe('parsearAtividadesVisao / Audio', () => {
  it('visão sem descrição monta a partir dos nomes', () => {
    expect(parsearAtividadesVisao('{"atividades":[{"tipo":"corrida","nome":"Corrida","duracao_min":30}]}').descricao).toBe('Corrida');
  });
  it('visão usa a descrição da IA quando vem', () => {
    expect(parsearAtividadesVisao('{"atividades":[],"descricao":"print da esteira"}').descricao).toBe('print da esteira');
  });
  it('áudio devolve a transcrição', () => {
    const r = parsearAtividadesAudio('{"atividades":[],"transcricao":"corri meia hora"}');
    expect(r.transcricao).toBe('corri meia hora');
  });
});

describe('atividadeEntradaSchema', () => {
  it('aceita entrada válida', () => {
    expect(atividadeEntradaSchema.safeParse({ tipo: 'corrida', nome: 'Corrida', duracao_min: 30, fc_media: 150 }).success).toBe(true);
  });
  it('rejeita slug desconhecido, duração ausente e fora de faixa', () => {
    expect(atividadeEntradaSchema.safeParse({ tipo: 'quidditch', nome: 'x', duracao_min: 30 }).success).toBe(false);
    expect(atividadeEntradaSchema.safeParse({ tipo: 'corrida', nome: 'x' }).success).toBe(false);
    expect(atividadeEntradaSchema.safeParse({ tipo: 'corrida', nome: 'x', duracao_min: 30, esforco: 11 }).success).toBe(false);
    expect(atividadeEntradaSchema.safeParse({ tipo: 'corrida', nome: 'x', duracao_min: 30, distancia_km: 0 }).success).toBe(false);
    expect(atividadeEntradaSchema.safeParse({ tipo: 'corrida', nome: 'x', duracao_min: 30, distancia_km: 0.001 }).success).toBe(false);
    expect(atividadeEntradaSchema.safeParse({ tipo: 'corrida', nome: 'x', duracao_min: 30, distancia_km: 0.01 }).success).toBe(true);
  });
});
