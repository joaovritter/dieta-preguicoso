import { describe, expect, it } from 'vitest';
import { LIMITE_ALIMENTOS, adicionarAlimento, blocosDe, editarAlimento, paraConfirmacao, podeAdicionar, removerAlimento, rotuloDaRefeicao, trocarRefeicao } from './grupos';
import type { Alimento, GrupoInterpretado, Interpretacao, Refeicao } from '../../lib/types';

const cafe: Refeicao = { id: 'cafe', nome: 'café', inicio: '05:00', fim: '10:59' };
const almoco: Refeicao = { id: 'almoco', nome: 'almoço', inicio: '11:00', fim: '15:59' };

const pao: Alimento = { nome: 'pão', quantidade_estimada: '55g', calorias: 150, carboidrato_g: 30, proteina_g: 5, gordura_g: 1 };
const arroz: Alimento = { nome: 'arroz', quantidade_estimada: '100g', calorias: 130, carboidrato_g: 28, proteina_g: 2, gordura_g: 0 };
const feijao: Alimento = { nome: 'feijão', quantidade_estimada: '80g', calorias: 90, carboidrato_g: 15, proteina_g: 6, gordura_g: 0 };

const grupo = (refeicao: Refeicao, alimentos: Alimento[]): GrupoInterpretado => ({
  refeicao_sugerida: refeicao,
  alimentos,
  totais: { calorias: 0, carboidrato_g: 0, proteina_g: 0, gordura_g: 0 },
});

const interpretacao = (grupos: GrupoInterpretado[]): Interpretacao => ({
  tipo_entrada: 'texto',
  descricao_bruta: 'x',
  midia_url: null,
  grupos,
});

describe('blocosDe', () => {
  it('um bloco por grupo, com chaves distintas', () => {
    const blocos = blocosDe(interpretacao([grupo(cafe, [pao]), grupo(almoco, [arroz])]));
    expect(blocos.map((b) => b.refeicao_id)).toEqual(['cafe', 'almoco']);
    expect(blocos[0]?.chave).not.toBe(blocos[1]?.chave);
  });
});

describe('trocarRefeicao', () => {
  it('trocar para a refeição de outro bloco junta os dois', () => {
    const blocos = blocosDe(interpretacao([grupo(cafe, [pao]), grupo(almoco, [arroz])]));
    const r = trocarRefeicao(blocos, blocos[0]!.chave, 'almoco');
    expect(r).toHaveLength(1);
    expect(r[0]?.refeicao_id).toBe('almoco');
    expect(r[0]?.alimentos.map((a) => a.nome)).toEqual(['arroz', 'pão']);
  });
  it('trocar para refeição livre só muda o id', () => {
    const blocos = blocosDe(interpretacao([grupo(cafe, [pao])]));
    const r = trocarRefeicao(blocos, blocos[0]!.chave, 'almoco');
    expect(r).toHaveLength(1);
    expect(r[0]?.refeicao_id).toBe('almoco');
  });
});

describe('removerAlimento', () => {
  it('remover o único item faz o bloco sumir', () => {
    const blocos = blocosDe(interpretacao([grupo(cafe, [pao]), grupo(almoco, [arroz])]));
    const r = removerAlimento(blocos, blocos[0]!.chave, 0);
    expect(r.map((b) => b.refeicao_id)).toEqual(['almoco']);
  });
  it('mantém o bloco quando sobram itens', () => {
    const blocos = blocosDe(interpretacao([grupo(almoco, [arroz, feijao])]));
    const r = removerAlimento(blocos, blocos[0]!.chave, 0);
    expect(r[0]?.alimentos).toEqual([feijao]);
  });
});

describe('editar e adicionar', () => {
  it('editarAlimento troca só o índice indicado', () => {
    const blocos = blocosDe(interpretacao([grupo(almoco, [arroz, feijao])]));
    const r = editarAlimento(blocos, blocos[0]!.chave, 1, pao);
    expect(r[0]?.alimentos).toEqual([arroz, pao]);
  });
  it('adicionarAlimento acrescenta ao bloco e não muda o original', () => {
    const blocos = blocosDe(interpretacao([grupo(almoco, [])]));
    const r = adicionarAlimento(blocos, blocos[0]!.chave, arroz);
    expect(r[0]?.alimentos).toEqual([arroz]);
    expect(blocos[0]?.alimentos).toEqual([]);
  });
});

describe('paraConfirmacao', () => {
  it('ignora bloco vazio e não leva a chave', () => {
    const blocos = blocosDe(interpretacao([grupo(cafe, []), grupo(almoco, [arroz])]));
    expect(paraConfirmacao(blocos)).toEqual([{ refeicao_id: 'almoco', alimentos: [arroz] }]);
  });
});

describe('rotuloDaRefeicao', () => {
  const nomes = (...ns: string[]) => ns.map((nome) => ({ ...arroz, nome }));
  it('um bloco só mantém "refeição"', () => {
    expect(rotuloDaRefeicao(nomes('ovo'), 1)).toBe('refeição');
  });
  it('bloco vazio usa "refeição"', () => {
    expect(rotuloDaRefeicao([], 2)).toBe('refeição');
  });
  it('lista até 3 alimentos com "e"', () => {
    expect(rotuloDaRefeicao(nomes('ovo'), 2)).toBe('refeição de ovo');
    expect(rotuloDaRefeicao(nomes('ovo', 'queijo mussarela'), 2)).toBe('refeição de ovo e queijo mussarela');
    expect(rotuloDaRefeicao(nomes('ovo', 'pão', 'café'), 2)).toBe('refeição de ovo, pão e café');
  });
  it('com mais de 3 mostra 2 e "mais N"', () => {
    expect(rotuloDaRefeicao(nomes('ovo', 'pão', 'café', 'suco', 'bolo'), 2)).toBe('refeição de ovo, pão e mais 3');
  });
});

describe('limite de alimentos', () => {
  const comN = (n: number) => blocosDe(interpretacao([grupo(cafe, Array.from({ length: n }, () => pao))]));
  it('permite adicionar abaixo do limite', () => {
    expect(podeAdicionar(comN(LIMITE_ALIMENTOS - 1))).toBe(true);
  });
  it('bloqueia ao atingir o limite somando todos os blocos', () => {
    const blocos = blocosDe(interpretacao([grupo(cafe, Array(25).fill(pao)), grupo(almoco, Array(15).fill(arroz))]));
    expect(podeAdicionar(blocos)).toBe(false);
    expect(LIMITE_ALIMENTOS).toBe(40);
  });
});
