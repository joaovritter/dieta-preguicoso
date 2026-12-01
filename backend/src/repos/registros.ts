import type { PoolClient } from 'pg';
import { consultar, consultarUm, pool, transacao } from '../db/index.js';
import { recalcularCaloriasDosAlimentos, somarTotais } from '../domain/nutricao.js';
import { paraPerfilPublico } from '../domain/social.js';
import { apagarMidiaSeOrfaTravada, travarMidia } from './midias.js';
import { SQL_TOTAL_AMIGOS, SQL_TOTAL_POSTS } from './social.js';
import type {
  Alimento,
  Objetivo,
  Post,
  Registro,
  TipoEntrada,
} from '../domain/tipos.js';

interface LinhaRegistro {
  id: string;
  tipo_entrada: TipoEntrada;
  refeicao_id: string;
  refeicao_nome: string;
  descricao_bruta: string;
  midia_url: string | null;
  alimentos_detectados: Alimento[];
  calorias_total: number;
  carboidrato_total_g: number;
  proteina_total_g: number;
  gordura_total_g: number;
  criado_em: Date;
}

const COLUNAS = `r.id, r.tipo_entrada, r.refeicao_id, ref.nome AS refeicao_nome,
  r.descricao_bruta, r.midia_url, r.alimentos_detectados, r.calorias_total,
  r.carboidrato_total_g, r.proteina_total_g, r.gordura_total_g, r.criado_em`;

const DE = `FROM registros_alimentares r JOIN refeicoes_usuario ref ON ref.id = r.refeicao_id`;

function paraRegistro(l: LinhaRegistro): Registro {
  return {
    id: l.id,
    tipo_entrada: l.tipo_entrada,
    refeicao_id: l.refeicao_id,
    refeicao_nome: l.refeicao_nome,
    descricao_bruta: l.descricao_bruta,
    midia_url: l.midia_url,
    alimentos_detectados: l.alimentos_detectados ?? [],
    calorias_total: l.calorias_total,
    carboidrato_total_g: l.carboidrato_total_g,
    proteina_total_g: l.proteina_total_g,
    gordura_total_g: l.gordura_total_g,
    criado_em: l.criado_em.toISOString(),
  };
}

/**
 * `RETURNING` do INSERT/UPDATE não alcança a tabela do JOIN (o nome da refeição),
 * então essas escritas devolvem só o `id` e o registro completo vem daqui.
 */
async function porId(id: string): Promise<Registro> {
  const linha = await consultarUm<LinhaRegistro>(`SELECT ${COLUNAS} ${DE} WHERE r.id = $1`, [id]);
  if (!linha) throw new Error(`registro ${id} sumiu logo após ser gravado`);
  return paraRegistro(linha);
}

export interface BaseRegistros {
  userId: string;
  tipo_entrada: TipoEntrada;
  descricao_bruta: string;
  midia_url: string | null;
}

export interface ItemRegistro {
  refeicao_id: string;
  alimentos: Alimento[];
  criado_em: Date;
}

/**
 * Um registro por item, todos numa transação: ou entram todos ou nenhum.
 * Devolve na ordem dos itens; a leitura vem depois do COMMIT.
 */
export async function criarRegistros(base: BaseRegistros, itens: ItemRegistro[]): Promise<Registro[]> {
  const ids = await transacao((c) => inserirRegistros(c, base, itens));
  return lerPorIds(ids);
}

/** Lê registros já commitados, na ordem dos ids. */
export function lerPorIds(ids: string[]): Promise<Registro[]> {
  return Promise.all(ids.map(porId));
}

/** INSERTs dos registros na transação do chamador (que decide o COMMIT). Devolve os ids. */
export async function inserirRegistros(
  c: PoolClient,
  base: BaseRegistros,
  itens: ItemRegistro[],
): Promise<string[]> {
  const novos: string[] = [];
  for (const item of itens) {
    const t = somarTotais(item.alimentos);
    const r = await c.query<{ id: string }>(
      `INSERT INTO registros_alimentares
         (user_id, tipo_entrada, refeicao_id, descricao_bruta, midia_url, alimentos_detectados,
          calorias_total, carboidrato_total_g, proteina_total_g, gordura_total_g, criado_em)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, $10, $11)
       RETURNING id`,
      [
        base.userId,
        base.tipo_entrada,
        item.refeicao_id,
        base.descricao_bruta,
        base.midia_url,
        JSON.stringify(item.alimentos),
        t.calorias,
        t.carboidrato_g,
        t.proteina_g,
        t.gordura_g,
        item.criado_em,
      ],
    );
    const id = r.rows[0]?.id;
    if (!id) throw new Error('INSERT em registros_alimentares não devolveu linha');
    novos.push(id);
  }
  return novos;
}

export async function listarNoIntervalo(
  userId: string,
  inicio: Date,
  fim: Date,
): Promise<Registro[]> {
  const linhas = await consultar<LinhaRegistro>(
    `SELECT ${COLUNAS} ${DE}
     WHERE r.user_id = $1 AND r.criado_em >= $2 AND r.criado_em < $3
     ORDER BY r.criado_em ASC`,
    [userId, inicio, fim],
  );
  return linhas.map(paraRegistro);
}

export async function buscarRegistro(userId: string, id: string): Promise<Registro | null> {
  const linha = await consultarUm<LinhaRegistro>(
    `SELECT ${COLUNAS} ${DE} WHERE r.id = $1 AND r.user_id = $2`,
    [id, userId],
  );
  return linha ? paraRegistro(linha) : null;
}

export async function atualizarRegistro(
  userId: string,
  id: string,
  campos: { refeicao_id?: string; alimentos?: Alimento[] },
): Promise<Registro | null> {
  const atual = await buscarRegistro(userId, id);
  if (!atual) return null;

  // `calorias` de cada alimento é sempre recalculado a partir dos macros ao editar —
  // a IA continua livre para estimar na primeira vez (criarRegistros não passa por aqui).
  const alimentos = campos.alimentos
    ? recalcularCaloriasDosAlimentos(campos.alimentos)
    : atual.alimentos_detectados;
  const refeicaoId = campos.refeicao_id ?? atual.refeicao_id;
  const t = somarTotais(alimentos);

  const linha = await consultarUm<{ id: string }>(
    `UPDATE registros_alimentares
     SET refeicao_id = $3, alimentos_detectados = $4::jsonb, calorias_total = $5,
         carboidrato_total_g = $6, proteina_total_g = $7, gordura_total_g = $8
     WHERE id = $1 AND user_id = $2
     RETURNING id`,
    [id, userId, refeicaoId, JSON.stringify(alimentos), t.calorias, t.carboidrato_g, t.proteina_g, t.gordura_g],
  );
  return linha ? porId(linha.id) : null;
}

/**
 * Apaga o registro e, na mesma transação e sob a trava da URL, o arquivo de mídia que
 * ficou sem referência. Tomar a trava antes do DELETE fecha a janela em que outra pessoa
 * poderia confirmar com a mesma URL entre a remoção da referência e a checagem.
 */
export async function apagarRegistro(userId: string, id: string): Promise<boolean> {
  return transacao(async (c) => {
    const atual = await c.query<{ midia_url: string | null }>(
      'SELECT midia_url FROM registros_alimentares WHERE id = $1 AND user_id = $2',
      [id, userId],
    );
    const url = atual.rows[0]?.midia_url ?? null;
    if (url) await travarMidia(c, url);
    const r = await c.query('DELETE FROM registros_alimentares WHERE id = $1 AND user_id = $2', [id, userId]);
    if (r.rowCount === 0) return false;
    if (url) await apagarMidiaSeOrfaTravada(c, url);
    return true;
  });
}

/** Registros do usuário que usam essa mídia (retry idempotente do confirmar). */
export async function buscarRegistrosPorMidia(
  userId: string,
  midiaUrl: string,
  c: PoolClient | typeof pool = pool,
): Promise<Registro[]> {
  const r = await c.query<LinhaRegistro>(
    `SELECT ${COLUNAS} ${DE} WHERE r.user_id = $1 AND r.midia_url = $2 ORDER BY r.criado_em, r.id`,
    [userId, midiaUrl],
  );
  return r.rows.map(paraRegistro);
}

interface LinhaPost extends LinhaRegistro {
  autor_id: string;
  autor_nome: string;
  autor_tag: string;
  autor_objetivo: Objetivo;
  autor_foto_url: string | null;
  autor_total_posts: number;
  autor_total_amigos: number;
  curtidas: number;
  curti: boolean;
  salvo: boolean;
  comentarios: number;
}

/**
 * Refeições de um conjunto de pessoas, mais recentes primeiro — é o feed.
 * `antes` pagina: passe o `criado_em` do último post da página anterior.
 * `observadorId` é quem está vendo: decide `curti` e `salvo`.
 */
export async function feedDeUsuarios(
  observadorId: string,
  userIds: string[],
  antes: Date | null,
  limite: number,
): Promise<Post[]> {
  if (userIds.length === 0) return [];

  const linhas = await consultar<LinhaPost>(
    `SELECT ${COLUNAS},
            u.id AS autor_id, u.nome AS autor_nome, u.tag AS autor_tag,
            u.objetivo AS autor_objetivo, u.foto_url AS autor_foto_url,
            ${SQL_TOTAL_POSTS} AS autor_total_posts, ${SQL_TOTAL_AMIGOS} AS autor_total_amigos,
            (SELECT count(*)::int FROM curtidas c WHERE c.registro_id = r.id) AS curtidas,
            EXISTS (SELECT 1 FROM curtidas c WHERE c.registro_id = r.id AND c.user_id = $4) AS curti,
            EXISTS (SELECT 1 FROM refeicoes_salvas s WHERE s.origem_registro_id = r.id AND s.user_id = $4) AS salvo,
            (SELECT count(*)::int FROM comentarios cm WHERE cm.registro_id = r.id) AS comentarios
     ${DE}
     JOIN users u ON u.id = r.user_id
     WHERE r.user_id = ANY($1::uuid[])
       AND u.desativada_em IS NULL
       AND ($2::timestamptz IS NULL OR r.criado_em < $2)
     ORDER BY r.criado_em DESC
     LIMIT $3`,
    [userIds, antes, limite, observadorId],
  );

  return linhas.map((l) => ({
    ...paraRegistro(l),
    autor: paraPerfilPublico({
      id: l.autor_id,
      nome: l.autor_nome,
      tag: l.autor_tag,
      objetivo: l.autor_objetivo,
      foto_url: l.autor_foto_url,
      total_posts: l.autor_total_posts,
      total_amigos: l.autor_total_amigos,
    }),
    curtidas: l.curtidas,
    curti: l.curti,
    salvo: l.salvo,
    comentarios: l.comentarios,
  }));
}

export interface TotalDoDia {
  calorias: number;
  quantidade: number;
}

/**
 * Calorias somadas por dia do calendário da pessoa, num intervalo. Uma consulta só:
 * o agrupamento por dia local acontece no banco, com o fuso do dono dos registros.
 */
export async function caloriasPorDia(
  userId: string,
  inicio: Date,
  fim: Date,
  timezone: string,
): Promise<Map<string, TotalDoDia>> {
  const linhas = await consultar<{ data: string; calorias: number; quantidade: number }>(
    `SELECT to_char(criado_em AT TIME ZONE $4, 'YYYY-MM-DD') AS data,
            sum(calorias_total) AS calorias,
            count(*)::int AS quantidade
     FROM registros_alimentares
     WHERE user_id = $1 AND criado_em >= $2 AND criado_em < $3
     GROUP BY 1`,
    [userId, inicio, fim, timezone],
  );

  return new Map(
    linhas.map((l) => [l.data, { calorias: Number(l.calorias), quantidade: l.quantidade }]),
  );
}
