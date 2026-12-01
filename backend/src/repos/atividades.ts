import type { PoolClient } from 'pg';
import { consultar, consultarUm, pool, transacao } from '../db/index.js';
import type { SlugAtividade } from '../domain/catalogoAtividades.js';
import type { MetodoCalculo, PerfilUsado } from '../domain/gasto.js';
import type { TipoEntrada } from '../domain/tipos.js';

export interface Atividade {
  id: string;
  tipo: string;
  nome: string;
  origem: string;
  duracao_min: number;
  esforco: number | null;
  fc_media: number | null;
  distancia_km: number | null;
  kcal_aparelho: number | null;
  kcal_aparelho_ativas: boolean | null;
  kcal: number;
  metodo_calculo: MetodoCalculo;
  realizada_em: string;
  entrada_id: string | null;
}

export interface EntradaAtividade {
  id: string;
  tipo_entrada: TipoEntrada;
  descricao_bruta: string;
  midia_url: string | null;
  criado_em: string;
}

export interface NovaAtividade {
  tipo: SlugAtividade;
  nome: string;
  duracao_min: number;
  esforco: number | null;
  fc_media: number | null;
  distancia_km: number | null;
  kcal_aparelho: number | null;
  kcal_aparelho_ativas: boolean | null;
  kcal: number;
  metodo_calculo: MetodoCalculo;
  perfil_usado: PerfilUsado;
}

interface LinhaAtividade extends Omit<Atividade, 'realizada_em'> {
  realizada_em: Date;
  perfil_usado: PerfilUsado;
}

interface LinhaEntrada extends Omit<EntradaAtividade, 'criado_em'> {
  criado_em: Date;
}

const COLUNAS = `id, entrada_id, origem, tipo, nome, duracao_min, esforco, fc_media, distancia_km,
  kcal_aparelho, kcal_aparelho_ativas, kcal, metodo_calculo, perfil_usado, realizada_em`;

const COLUNAS_ENTRADA = 'id, tipo_entrada, descricao_bruta, midia_url, criado_em';

function paraAtividade(l: LinhaAtividade): Atividade {
  return {
    id: l.id,
    tipo: l.tipo,
    nome: l.nome,
    origem: l.origem,
    duracao_min: l.duracao_min,
    esforco: l.esforco,
    fc_media: l.fc_media,
    distancia_km: l.distancia_km,
    kcal_aparelho: l.kcal_aparelho,
    kcal_aparelho_ativas: l.kcal_aparelho_ativas,
    kcal: l.kcal,
    metodo_calculo: l.metodo_calculo,
    realizada_em: l.realizada_em.toISOString(),
    entrada_id: l.entrada_id,
  };
}

function paraEntrada(l: LinhaEntrada): EntradaAtividade {
  return {
    id: l.id,
    tipo_entrada: l.tipo_entrada,
    descricao_bruta: l.descricao_bruta,
    midia_url: l.midia_url,
    criado_em: l.criado_em.toISOString(),
  };
}

export function criarEntradaComAtividades(
  userId: string,
  entrada: { tipo_entrada: TipoEntrada; descricao_bruta: string; midia_url: string | null },
  atividades: NovaAtividade[],
  realizadaEm: Date,
): Promise<{ entrada: EntradaAtividade; atividades: Atividade[] }> {
  return transacao((c) => inserirEntradaComAtividades(c, userId, entrada, atividades, realizadaEm));
}

/** Mesmos INSERTs, na transação do chamador (que decide o COMMIT). */
export async function inserirEntradaComAtividades(
  c: PoolClient,
  userId: string,
  entrada: { tipo_entrada: TipoEntrada; descricao_bruta: string; midia_url: string | null },
  atividades: NovaAtividade[],
  realizadaEm: Date,
): Promise<{ entrada: EntradaAtividade; atividades: Atividade[] }> {
  {
    const e = await c.query<LinhaEntrada>(
      `INSERT INTO entradas_atividade (user_id, tipo_entrada, descricao_bruta, midia_url)
       VALUES ($1, $2, $3, $4)
       RETURNING ${COLUNAS_ENTRADA}`,
      [userId, entrada.tipo_entrada, entrada.descricao_bruta, entrada.midia_url],
    );
    const nova = e.rows[0];
    if (!nova) throw new Error('INSERT em entradas_atividade não devolveu linha');

    // Uma só instrução com todas as linhas: 14 parâmetros por atividade.
    const params: unknown[] = [];
    const valores = atividades.map((a, i) => {
      const b = i * 14;
      params.push(
        userId, nova.id, a.tipo, a.nome, a.duracao_min, a.esforco, a.fc_media, a.distancia_km,
        a.kcal_aparelho, a.kcal_aparelho_ativas, a.kcal, a.metodo_calculo,
        JSON.stringify(a.perfil_usado), realizadaEm,
      );
      const p = (n: number) => `$${b + n}`;
      return `(${p(1)}, ${p(2)}, ${p(3)}, ${p(4)}, ${p(5)}, ${p(6)}, ${p(7)}, ${p(8)}, ${p(9)}, ${p(10)}, ${p(11)}, ${p(12)}, ${p(13)}::jsonb, ${p(14)})`;
    });
    const r = await c.query<LinhaAtividade>(
      `INSERT INTO atividades
         (user_id, entrada_id, tipo, nome, duracao_min, esforco, fc_media, distancia_km,
          kcal_aparelho, kcal_aparelho_ativas, kcal, metodo_calculo, perfil_usado, realizada_em)
       VALUES ${valores.join(', ')}
       RETURNING ${COLUNAS}`,
      params,
    );
    return { entrada: paraEntrada(nova), atividades: r.rows.map(paraAtividade) };
  }
}

export async function buscarAtividade(
  userId: string,
  id: string,
): Promise<{ atividade: Atividade; entrada: EntradaAtividade | null; perfil_usado: PerfilUsado } | null> {
  const linha = await consultarUm<LinhaAtividade>(
    `SELECT ${COLUNAS} FROM atividades WHERE id = $1 AND user_id = $2`,
    [id, userId],
  );
  if (!linha) return null;
  const entrada = linha.entrada_id
    ? await consultarUm<LinhaEntrada>(
        `SELECT ${COLUNAS_ENTRADA} FROM entradas_atividade WHERE id = $1 AND user_id = $2`,
        [linha.entrada_id, userId],
      )
    : null;
  return {
    atividade: paraAtividade(linha),
    entrada: entrada ? paraEntrada(entrada) : null,
    perfil_usado: linha.perfil_usado,
  };
}

const CAMPOS_EDITAVEIS = [
  'tipo', 'nome', 'duracao_min', 'esforco', 'fc_media', 'distancia_km', 'kcal_aparelho',
  'kcal_aparelho_ativas', 'kcal', 'metodo_calculo', 'perfil_usado',
] as const;

/** Só os campos presentes (`undefined` = não mexe); `null` explícito limpa a coluna. */
export async function atualizarAtividade(
  userId: string,
  id: string,
  campos: Partial<NovaAtividade>,
): Promise<Atividade | null> {
  const sets: string[] = [];
  const params: unknown[] = [id, userId];
  for (const k of CAMPOS_EDITAVEIS) {
    const v = campos[k];
    if (v === undefined) continue;
    params.push(k === 'perfil_usado' ? JSON.stringify(v) : v);
    sets.push(`${k} = $${params.length}${k === 'perfil_usado' ? '::jsonb' : ''}`);
  }
  if (sets.length === 0) return (await buscarAtividade(userId, id))?.atividade ?? null;

  const linha = await consultarUm<LinhaAtividade>(
    `UPDATE atividades SET ${sets.join(', ')} WHERE id = $1 AND user_id = $2 RETURNING ${COLUNAS}`,
    params,
  );
  return linha ? paraAtividade(linha) : null;
}

/**
 * Apaga a atividade; se a entrada ficou sem nenhuma, apaga a entrada também e devolve o
 * `midia_url` dela — o chamador remove o arquivo depois do commit.
 */
export async function apagarAtividade(
  userId: string,
  id: string,
): Promise<{ apagou: boolean; midiaOrfa: string | null }> {
  return transacao(async (c) => {
    const d = await c.query<{ entrada_id: string | null }>(
      'DELETE FROM atividades WHERE id = $1 AND user_id = $2 RETURNING entrada_id',
      [id, userId],
    );
    const apagada = d.rows[0];
    if (!apagada) return { apagou: false, midiaOrfa: null };
    if (!apagada.entrada_id) return { apagou: true, midiaOrfa: null };

    const e = await c.query<{ midia_url: string | null }>(
      `DELETE FROM entradas_atividade e
       WHERE e.id = $1 AND e.user_id = $2
         AND NOT EXISTS (SELECT 1 FROM atividades a WHERE a.entrada_id = e.id)
       RETURNING e.midia_url`,
      [apagada.entrada_id, userId],
    );
    return { apagou: true, midiaOrfa: e.rows[0]?.midia_url ?? null };
  });
}

export async function listarAtividadesNoIntervalo(
  userId: string,
  inicio: Date,
  fim: Date,
): Promise<Atividade[]> {
  const linhas = await consultar<LinhaAtividade>(
    `SELECT ${COLUNAS} FROM atividades
     WHERE user_id = $1 AND realizada_em >= $2 AND realizada_em < $3
     ORDER BY realizada_em ASC, id`,
    [userId, inicio, fim],
  );
  return linhas.map(paraAtividade);
}

/** Entrada do usuário que usa essa mídia, com suas atividades (retry idempotente do confirmar). */
export async function buscarEntradaPorMidia(
  userId: string,
  midiaUrl: string,
  c: PoolClient | typeof pool = pool,
): Promise<{ entrada: EntradaAtividade; atividades: Atividade[] } | null> {
  const e = (
    await c.query<LinhaEntrada>(
      `SELECT ${COLUNAS_ENTRADA} FROM entradas_atividade
       WHERE user_id = $1 AND midia_url = $2 ORDER BY criado_em LIMIT 1`,
      [userId, midiaUrl],
    )
  ).rows[0];
  if (!e) return null;
  const linhas = await c.query<LinhaAtividade>(
    `SELECT ${COLUNAS} FROM atividades WHERE entrada_id = $1 AND user_id = $2 ORDER BY realizada_em, id`,
    [e.id, userId],
  );
  return { entrada: paraEntrada(e), atividades: linhas.rows.map(paraAtividade) };
}

/** Mesmo contrato de `expirarMidiasAntigas` dos registros. */
export async function expirarMidiasAntigasAtividades(antesDe: Date): Promise<string[]> {
  const linhas = await consultar<{ midia_url: string }>(
    `UPDATE entradas_atividade e SET midia_url = NULL
     FROM (SELECT id, midia_url FROM entradas_atividade
           WHERE midia_url IS NOT NULL AND criado_em < $1 FOR UPDATE) v
     WHERE e.id = v.id
     RETURNING v.midia_url`,
    [antesDe],
  );
  return linhas.map((l) => l.midia_url);
}
