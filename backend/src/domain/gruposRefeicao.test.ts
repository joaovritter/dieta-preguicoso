import { describe, expect, it } from 'vitest';
import { horarioDaRefeicao, montarGrupos } from './gruposRefeicao.js';
import { localParaUtc } from './tempo.js';
import type { Alimento, Refeicao } from './tipos.js';

const TZ = 'America/Sao_Paulo';

const cafe: Refeicao = { id: 'cafe', nome: 'Café da manhã', inicio: '05:00', fim: '10:00' };
const almoco: Refeicao = { id: 'almoco', nome: 'Almoço', inicio: '10:01', fim: '15:00' };
const lanche: Refeicao = { id: 'lanche', nome: 'Lanche', inicio: '15:01', fim: '18:00' };
const janta: Refeicao = { id: 'janta', nome: 'Janta', inicio: '18:01', fim: '22:00' };
const ceia: Refeicao = { id: 'ceia', nome: 'Ceia', inicio: '22:01', fim: '04:59' };
const refeicoes = [cafe, almoco, lanche, janta, ceia];

function alimento(nome: string): Alimento {
  return { nome, quantidade_estimada: '1 porção', calorias: 100, carboidrato_g: 10, proteina_g: 5, gordura_g: 2 };
}
const ovos = alimento('ovos');
const arroz = alimento('arroz');

/** Horário local de parede em 2026-12-01 (ou outro dia) como instante UTC. */
function local(hora: number, minuto: number, dia = 1, mes = 12): Date {
  return localParaUtc(2026, mes, dia, hora, minuto, TZ);
}

describe('montarGrupos', () => {
  it('mantém uma refeição por grupo, na ordem citada', () => {
    const r = montarGrupos(
      [
        { refeicao: 'Café da manhã', alimentos: [ovos] },
        { refeicao: 'Almoço', alimentos: [arroz] },
      ],
      refeicoes,
      local(20, 0),
      TZ,
    );
    expect(r.map((g) => g.refeicao.id)).toEqual(['cafe', 'almoco']);
    expect(r[0]!.alimentos).toEqual([ovos]);
    expect(r[1]!.alimentos).toEqual([arroz]);
  });

  it('casa o nome sem acento, sem diferença de caixa e com espaços', () => {
    const r = montarGrupos(
      [
        { refeicao: ' almoco ', alimentos: [arroz] },
        { refeicao: 'CAFÉ DA MANHÃ', alimentos: [ovos] },
      ],
      refeicoes,
      local(20, 0),
      TZ,
    );
    expect(r.map((g) => g.refeicao.id)).toEqual(['almoco', 'cafe']);
  });

  it('nome desconhecido cai na refeição do horário', () => {
    const r = montarGrupos([{ refeicao: 'brunch', alimentos: [ovos] }], refeicoes, local(12, 30), TZ);
    expect(r.map((g) => g.refeicao.id)).toEqual(['almoco']);
  });

  it('grupos que terminam na mesma refeição se juntam', () => {
    const r = montarGrupos(
      [
        { refeicao: null, alimentos: [ovos] },
        { refeicao: 'Almoço', alimentos: [arroz] },
      ],
      refeicoes,
      local(12, 30),
      TZ,
    );
    expect(r).toHaveLength(1);
    expect(r[0]!.refeicao.id).toBe('almoco');
    expect(r[0]!.alimentos).toEqual([ovos, arroz]);
  });

  it('grupo único sem refeição cai na do horário, e o horário dela é a base', () => {
    const base = local(12, 30);
    const r = montarGrupos([{ refeicao: null, alimentos: [ovos] }], refeicoes, base, TZ);
    expect(r).toHaveLength(1);
    expect(r[0]!.refeicao.id).toBe('almoco');
    expect(horarioDaRefeicao(r[0]!.refeicao, base, base, TZ, refeicoes)).toEqual(base);
  });

  it('descarta grupo sem alimento', () => {
    const r = montarGrupos(
      [
        { refeicao: 'Café da manhã', alimentos: [] },
        { refeicao: 'Almoço', alimentos: [arroz] },
      ],
      refeicoes,
      local(20, 0),
      TZ,
    );
    expect(r.map((g) => g.refeicao.id)).toEqual(['almoco']);
  });

  it('limita a 40 alimentos no total, cortando os excedentes do fim', () => {
    const trinta = (p: string) => Array.from({ length: 30 }, (_, i) => alimento(`${p}${i}`));
    const r = montarGrupos(
      [
        { refeicao: 'Café da manhã', alimentos: trinta('a') },
        { refeicao: 'Almoço', alimentos: trinta('b') },
      ],
      refeicoes,
      local(20, 0),
      TZ,
    );
    expect(r.reduce((s, g) => s + g.alimentos.length, 0)).toBe(40);
    expect(r[0]!.alimentos).toHaveLength(30);
    expect(r[1]!.alimentos).toHaveLength(10);
  });
});

describe('horarioDaRefeicao', () => {
  it('refeição passada do dia usa o início dela', () => {
    const base = local(20, 0);
    expect(horarioDaRefeicao(cafe, base, base, TZ, refeicoes)).toEqual(local(5, 0));
  });

  it('refeição do horário devolve a própria base', () => {
    const base = local(12, 30);
    expect(horarioDaRefeicao(almoco, base, base, TZ, refeicoes)).toEqual(base);
  });

  it('refeição futura, cujo início não chegou, devolve a base', () => {
    const base = local(9, 0);
    expect(horarioDaRefeicao(janta, base, base, TZ, refeicoes)).toEqual(base);
  });

  it('ceia de madrugada é a refeição do horário e devolve a base', () => {
    const base = local(1, 0);
    expect(horarioDaRefeicao(ceia, base, base, TZ, refeicoes)).toEqual(base);
  });

  it('ceia citada às 20:00 devolve a base, pois 22:01 ainda não chegou', () => {
    const base = local(20, 0);
    expect(horarioDaRefeicao(ceia, base, base, TZ, refeicoes)).toEqual(base);
  });

  it('retroativo usa o início no dia da base', () => {
    const base = local(12, 0, 28, 11);
    const agora = local(20, 0);
    expect(horarioDaRefeicao(janta, base, agora, TZ, refeicoes)).toEqual(local(18, 1, 28, 11));
  });
});
