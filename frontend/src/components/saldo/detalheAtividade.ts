import type { Atividade, AtividadeEntrada, MetodoCalculo, TipoEntrada } from '../../lib/types';
import { kcalAparelhoValida, lerNumero, rascunhoDe, type Rascunho } from './atividadeForm';

const METODO: Record<MetodoCalculo, string> = {
  frequencia_cardiaca: 'pela frequência cardíaca média (Keytel 2005)',
  met: 'pela tabela de esforço (Compendium 2024)',
  aparelho: 'pelo seu aparelho',
};

export function textoDoMetodo(metodo: MetodoCalculo): string {
  return METODO[metodo];
}

const ORIGEM: Record<TipoEntrada, string> = { texto: 'texto', audio: 'áudio', foto: 'print' };

export function textoDaOrigem(tipo: TipoEntrada): string {
  return `registrada por ${ORIGEM[tipo]}`;
}

/** Dia (YYYY-MM-DD) de um instante no fuso do perfil; cai no fuso do aparelho se o fuso for inválido. */
export function diaNoFuso(iso: string, timezone: string): string {
  const instante = new Date(iso);
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(instante);
  } catch {
    return new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(instante);
  }
}

export function voltarParaSaldo(realizadaEm: string, timezone: string): string {
  return `/saldo?data=${diaNoFuso(realizadaEm, timezone)}`;
}

export interface FormAtividade {
  tipo: string;
  nome: string;
  texto: Rascunho;
  ativas: boolean | null;
}

export function formDe(a: Atividade): FormAtividade {
  return { tipo: a.tipo, nome: a.nome, texto: rascunhoDe(a), ativas: a.kcal_aparelho_ativas };
}

/**
 * Só os campos que mudaram, já nas faixas do backend. `invalido` quando algum campo editado
 * está fora da faixa (duração vazia incluída); `campos` vazio = nada a salvar.
 */
export function camposAlterados(a: Atividade, f: FormAtividade): { campos: Partial<AtividadeEntrada>; invalido: boolean } {
  const campos: Partial<AtividadeEntrada> = {};
  let invalido = false;
  const nome = f.nome.trim();
  if (nome === '') invalido = true;
  else if (nome !== a.nome) campos.nome = nome;
  if (f.tipo !== a.tipo) campos.tipo = f.tipo;

  const duracao = lerNumero(f.texto.duracao_min);
  if (duracao === null || !Number.isInteger(duracao) || duracao < 1 || duracao > 1440) invalido = true;
  else if (duracao !== a.duracao_min) campos.duracao_min = duracao;

  const opcional = (
    campo: 'esforco' | 'fc_media' | 'distancia_km' | 'kcal_aparelho',
    valido: (n: number) => boolean,
  ) => {
    const n = lerNumero(f.texto[campo]);
    if (n !== null && !valido(n)) invalido = true;
    else if (n !== a[campo]) campos[campo] = n;
  };
  opcional('esforco', (n) => Number.isInteger(n) && n >= 0 && n <= 10);
  opcional('fc_media', (n) => Number.isInteger(n) && n >= 40 && n <= 230);
  opcional('distancia_km', (n) => n > 0 && n <= 9999.99);
  opcional('kcal_aparelho', kcalAparelhoValida);
  if (f.ativas !== a.kcal_aparelho_ativas) campos.kcal_aparelho_ativas = f.ativas;
  return { campos, invalido };
}
