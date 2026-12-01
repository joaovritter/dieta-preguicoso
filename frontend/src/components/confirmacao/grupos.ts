import type { Alimento, EntradaConfirmacao, Interpretacao } from '../../lib/types';

/** Um bloco da tela de confirmação: uma refeição e seus alimentos, ainda editáveis. */
export interface BlocoEdicao {
  chave: string;
  refeicao_id: string;
  alimentos: Alimento[];
}

export function blocosDe(i: Interpretacao): BlocoEdicao[] {
  return i.grupos.map((g, indice) => ({
    chave: `b${indice}`,
    refeicao_id: g.refeicao_sugerida.id,
    alimentos: g.alimentos,
  }));
}

/** Trocar para a refeição de outro bloco junta os dois (a refeição é única na confirmação). */
export function trocarRefeicao(blocos: BlocoEdicao[], chave: string, refeicaoId: string): BlocoEdicao[] {
  const alvo = blocos.find((b) => b.chave === chave);
  if (alvo === undefined) return blocos;
  const outro = blocos.find((b) => b.chave !== chave && b.refeicao_id === refeicaoId);
  if (outro === undefined) return blocos.map((b) => (b.chave === chave ? { ...b, refeicao_id: refeicaoId } : b));
  return blocos
    .filter((b) => b.chave !== chave)
    .map((b) => (b.chave === outro.chave ? { ...b, alimentos: [...b.alimentos, ...alvo.alimentos] } : b));
}

/** O bloco que fica sem alimentos sai da lista. */
export function removerAlimento(blocos: BlocoEdicao[], chave: string, indice: number): BlocoEdicao[] {
  return blocos
    .map((b) => (b.chave === chave ? { ...b, alimentos: b.alimentos.filter((_, i) => i !== indice) } : b))
    .filter((b) => b.alimentos.length > 0);
}

export function editarAlimento(blocos: BlocoEdicao[], chave: string, indice: number, alimento: Alimento): BlocoEdicao[] {
  return blocos.map((b) =>
    b.chave === chave ? { ...b, alimentos: b.alimentos.map((a, i) => (i === indice ? alimento : a)) } : b,
  );
}

export function adicionarAlimento(blocos: BlocoEdicao[], chave: string, alimento: Alimento): BlocoEdicao[] {
  return blocos.map((b) => (b.chave === chave ? { ...b, alimentos: [...b.alimentos, alimento] } : b));
}

export function paraConfirmacao(blocos: BlocoEdicao[]): EntradaConfirmacao['grupos'] {
  return blocos
    .filter((b) => b.alimentos.length > 0)
    .map((b) => ({ refeicao_id: b.refeicao_id, alimentos: b.alimentos }));
}

/** O backend rejeita (400) mais de 40 alimentos no total por entrada. */
export const LIMITE_ALIMENTOS = 40;

export function podeAdicionar(blocos: BlocoEdicao[]): boolean {
  return blocos.reduce((soma, b) => soma + b.alimentos.length, 0) < LIMITE_ALIMENTOS;
}

/** Nome do grupo de chips: diz o que está sendo escolhido, pelos alimentos do bloco. */
export function rotuloDaRefeicao(alimentos: Alimento[], totalBlocos: number): string {
  if (totalBlocos <= 1 || alimentos.length === 0) return 'refeição';
  const nomes = alimentos.map((a) => a.nome);
  if (nomes.length > 3) return `refeição de ${nomes[0]}, ${nomes[1]} e mais ${nomes.length - 2}`;
  const ultimo = nomes[nomes.length - 1];
  return `refeição de ${nomes.length === 1 ? ultimo : `${nomes.slice(0, -1).join(', ')} e ${ultimo}`}`;
}
