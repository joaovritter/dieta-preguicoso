import { describe, expect, it } from 'vitest';
import { adicionarAlimento, blocosDe, editarAlimento, paraConfirmacao, removerAlimento, trocarRefeicao } from './grupos';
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
