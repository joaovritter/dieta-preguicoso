import { describe, expect, it } from 'vitest';
import { extrairMililitros, extrairNumero, parsearGrupos } from './parse.js';
import { AppError } from '../lib/erros.js';

/** Alimentos de todos os grupos: os testes de leitura dos itens não ligam para o agrupamento. */
const parsearAlimentos = (bruto: string) => parsearGrupos(bruto).flatMap((g) => g.alimentos);

describe('leitura dos alimentos', () => {
  it('lê a resposta bem-comportada', () => {
    const bruto = JSON.stringify({
      alimentos: [
        {
          nome: 'arroz branco',
          quantidade_estimada: '150g',
          calorias: 195,
          carboidrato_g: 42,
          proteina_g: 4,
          gordura_g: 0.4,
        },
      ],
    });
    expect(parsearAlimentos(bruto)).toEqual([
      {
        nome: 'arroz branco',
        quantidade_estimada: '150g',
        calorias: 195,
        carboidrato_g: 42,
        proteina_g: 4,
        gordura_g: 0.4,
      },
    ]);
  });

  it('desembrulha JSON vindo dentro de cerca de código', () => {
    const bruto = '```json\n{"alimentos":[{"nome":"ovo","quantidade_estimada":"1 un","calorias":72,"carboidrato_g":0.4,"proteina_g":6.3,"gordura_g":4.8}]}\n```';
    expect(parsearAlimentos(bruto)).toHaveLength(1);
  });

  it('aceita número em string e com unidade colada', () => {
    const bruto = JSON.stringify({
      alimentos: [
        {
          nome: 'pão',
          quantidade_estimada: '1 fatia',
          calorias: '80',
          carboidrato_g: '15 g',
          proteina_g: null,
          gordura_g: '1,2',
        },
      ],
    });
    expect(parsearAlimentos(bruto)[0]).toMatchObject({
      calorias: 80,
      carboidrato_g: 15,
      proteina_g: 0,
      gordura_g: 1.2,
    });
  });

  it('aceita lista vazia — foto sem comida é resposta válida', () => {
    expect(parsearAlimentos('{"alimentos":[]}')).toEqual([]);
  });

  it('rejeita resposta sem JSON', () => {
    expect(() => parsearAlimentos('desculpe, não consegui')).toThrow(AppError);
  });

  it('rejeita JSON sem a chave alimentos', () => {
    expect(() => parsearAlimentos('{"comida":[]}')).toThrow(AppError);
  });
});

describe('parsearGrupos', () => {
  const ovo = { nome: 'ovo', quantidade_estimada: '2 un', calorias: 144, carboidrato_g: 1, proteina_g: 12, gordura_g: 10 };
  const arroz = { nome: 'arroz', quantidade_estimada: '150g', calorias: 195, carboidrato_g: 42, proteina_g: 4, gordura_g: 0.4 };

  it('lê o formato novo com dois grupos', () => {
    const bruto = JSON.stringify({
      refeicoes: [
        { refeicao: 'Café da manhã', alimentos: [ovo] },
        { refeicao: 'Almoço', alimentos: [arroz] },
      ],
    });
    const grupos = parsearGrupos(bruto);
    expect(grupos).toHaveLength(2);
    expect(grupos[0]).toMatchObject({ refeicao: 'Café da manhã' });
    expect(grupos[1]?.alimentos[0]?.nome).toBe('arroz');
  });

  it('aceita 11 grupos sem rejeitar a resposta', () => {
    const grupos = Array.from({ length: 11 }, () => ({ refeicao: null, alimentos: [ovo] }));
    expect(parsearGrupos(JSON.stringify({ refeicoes: grupos }))).toHaveLength(11);
  });

  it('formato antigo vira um grupo sem refeição', () => {
    expect(parsearGrupos(JSON.stringify({ alimentos: [arroz] }))).toEqual([
      { refeicao: null, alimentos: [arroz] },
    ]);
  });

  it('refeicao que não é texto vira null', () => {
    const grupos = parsearGrupos(JSON.stringify({ refeicoes: [{ refeicao: 3, alimentos: [arroz] }] }));
    expect(grupos[0]?.refeicao).toBeNull();
  });

  it('arredonda os alimentos como parsearAlimentos', () => {
    const quebrado = { ...arroz, calorias: '195,26 kcal' };
    expect(parsearGrupos(JSON.stringify({ alimentos: [quebrado] }))[0]?.alimentos[0]?.calorias).toBe(195.3);
  });

  it('grupo com lista vazia é válido: um grupo sem alimentos', () => {
    expect(parsearGrupos('{"refeicoes":[{"refeicao":null,"alimentos":[]}]}')).toEqual([
      { refeicao: null, alimentos: [] },
    ]);
  });

  it('rejeita resposta sem nenhuma lista de alimentos', () => {
    expect(() => parsearGrupos('{"refeicoes":[]}')).toThrow(AppError);
    expect(() => parsearGrupos('{"comida":[]}')).toThrow(AppError);
    expect(() => parsearGrupos('desculpe, não consegui')).toThrow(AppError);
  });

  it('aceita JSON embrulhado em cerca de código', () => {
    const json = JSON.stringify({ refeicoes: [{ refeicao: null, alimentos: [ovo] }] });
    const bruto = ['```json', json, '```'].join('\n');
    expect(parsearGrupos(bruto)).toHaveLength(1);
  });
});

describe('extrairMililitros', () => {
  it.each([
    ['bebi 300ml de água', 300],
    ['500 ml', 500],
    ['tomei 1 litro', 1000],
    ['1,5 litros', 1500],
    ['2 copos', 500],
    ['uma garrafa não conta, mas 1 garrafa sim', 500],
    ['250', 250],
  ])('%s → %i ml', (texto, esperado) => {
    expect(extrairMililitros(texto)).toBe(esperado);
  });

  it('devolve null quando não há número', () => {
    expect(extrairMililitros('bebi bastante água')).toBeNull();
  });

  it('rejeita valor absurdo', () => {
    expect(extrairMililitros('50 litros')).toBeNull();
  });
});

describe('extrairNumero', () => {
  it('lê decimal inicial, vírgula, inteiro e ausência de número', () => {
    expect(extrairNumero('.5 km')).toBe(0.5);
    expect(extrairNumero(',5')).toBe(0.5);
    expect(extrairNumero('-.5')).toBe(-0.5);
    expect(extrairNumero('4,2 km')).toBe(4.2);
    expect(extrairNumero('42 g')).toBe(42);
    expect(extrairNumero('abc')).toBeNull();
  });
});
