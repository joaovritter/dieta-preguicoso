import { readdir, stat, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import type { PoolClient } from 'pg';
import { consultarUm, transacao } from '../db/index.js';
import { arquivosVencidos, ehNomeDeUpload } from '../domain/midiaOrfa.js';
import { env } from '../env.js';
import { DIR_UPLOADS, caminhoDaMidia, urlDaMidia } from '../lib/uploads.js';

/**
 * Primeiro argumento do advisory lock de duas chaves: separa as travas de mídia de
 * qualquer outro uso futuro de `pg_advisory_xact_lock(hashtext(...))` no banco.
 */
const NAMESPACE_MIDIA = 7001;

/**
 * Trava, até o fim da transação, quem mais mexer na mesma `midia_url`. Todo caminho que
 * remove a referência ou confere "ninguém referencia" e depois grava ou apaga o arquivo
 * toma esta trava antes — sem ela, dois confirmar simultâneos passam juntos pela checagem.
 * Regra anti-deadlock: cada transação toma no máximo UMA trava de mídia.
 */
export async function travarMidia(c: PoolClient, url: string): Promise<void> {
  await c.query('SELECT pg_advisory_xact_lock($1::int4, hashtext($2))', [NAMESPACE_MIDIA, url]);
}

/** Algum registro, entrada de atividade ou foto de perfil já aponta para esse arquivo? */
export async function midiaJaReferenciada(url: string, c?: PoolClient): Promise<boolean> {
  const sql = `SELECT (EXISTS (SELECT 1 FROM registros_alimentares WHERE midia_url = $1)
          OR EXISTS (SELECT 1 FROM entradas_atividade WHERE midia_url = $1)
          OR EXISTS (SELECT 1 FROM users WHERE foto_url = $1)) AS existe`;
  if (c) return (await c.query<{ existe: boolean }>(sql, [url])).rows[0]?.existe ?? false;
  return (await consultarUm<{ existe: boolean }>(sql, [url]))?.existe ?? false;
}

/**
 * Apaga o arquivo se nenhuma linha o referencia. EXIGE que `c` já tenha a trava da URL
 * (`travarMidia`): chame na mesma transação que removeu a referência, para que não exista
 * janela entre "tirei a referência" e "conferi que ninguém mais tem". Um confirmar
 * concorrente espera a trava e, ao conferir `midiaExiste`, já vê o arquivo sumido (400).
 * ENOENT não é erro (o arquivo já não existe); qualquer outro erro sobe. Devolve true se apagou.
 */
export async function apagarMidiaSeOrfaTravada(c: PoolClient, url: string): Promise<boolean> {
  const caminho = caminhoDaMidia(url);
  if (!caminho) return false;
  if (await midiaJaReferenciada(url, c)) return false;
  try {
    await unlink(caminho);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
  }
  return true;
}

/** Trava a URL e apaga o arquivo se ninguém o referencia, numa transação própria. */
export async function apagarMidiaSeOrfa(url: string): Promise<boolean> {
  return transacao(async (c) => {
    await travarMidia(c, url);
    return apagarMidiaSeOrfaTravada(c, url);
  });
}

/**
 * Zera a mídia dos registros e entradas fora da janela de retenção e apaga os arquivos
 * que ficaram sem referência. Uma URL por transação: cada uma toma uma única trava e
 * remove a referência e confere/apaga sob ela, então não há ordem de travas a respeitar
 * (nenhum deadlock entre este job e os confirmar/apagar). Devolve quantos arquivos apagou.
 */
export async function expirarMidias(antesDe: Date): Promise<number> {
  const candidatas = await consultarUm<{ urls: string[] }>(
    `SELECT COALESCE(array_agg(DISTINCT midia_url), '{}') AS urls FROM (
       SELECT midia_url FROM registros_alimentares WHERE midia_url IS NOT NULL AND criado_em < $1
       UNION ALL
       SELECT midia_url FROM entradas_atividade WHERE midia_url IS NOT NULL AND criado_em < $1
     ) t`,
    [antesDe],
  );
  let apagados = 0;
  for (const url of candidatas?.urls ?? []) {
    try {
      const apagou = await transacao(async (c) => {
        await travarMidia(c, url);
        await c.query('UPDATE registros_alimentares SET midia_url = NULL WHERE midia_url = $1 AND criado_em < $2', [
          url,
          antesDe,
        ]);
        await c.query('UPDATE entradas_atividade SET midia_url = NULL WHERE midia_url = $1 AND criado_em < $2', [
          url,
          antesDe,
        ]);
        return apagarMidiaSeOrfaTravada(c, url);
      });
      if (apagou) apagados++;
    } catch (e) {
      console.error('[limpeza]', url, e);
    }
  }
  return apagados;
}

/**
 * Varre DIR_UPLOADS e apaga arquivos com mais de `retencaoOrfasDias` que nenhuma linha
 * referencia (uploads de interpretações descartadas). Só considera nomes que o próprio
 * upload gera (`<uuid>.<ext>`). Devolve quantos foram apagados.
 */
export async function limparMidiasOrfas(agora: Date = new Date()): Promise<number> {
  // Banco recriado ou DATABASE_URL errada: sem usuários nenhum arquivo teria referência,
  // e a varredura apagaria tudo que tem mais de 30 dias.
  const usuarios = await consultarUm<{ total: number }>('SELECT count(*) AS total FROM users');
  if (!usuarios || usuarios.total === 0) {
    console.warn('[limpeza] varredura de órfãs ignorada: o banco não tem nenhum usuário');
    return 0;
  }

  const nomes = (await readdir(DIR_UPLOADS)).filter(ehNomeDeUpload);
  const arquivos: { nome: string; mtime: Date }[] = [];
  for (const nome of nomes) {
    try {
      const s = await stat(join(DIR_UPLOADS, nome));
      if (s.isFile()) arquivos.push({ nome, mtime: s.mtime });
    } catch {
      // sumiu entre o readdir e o stat: nada a fazer
    }
  }
  let apagados = 0;
  for (const nome of arquivosVencidos(arquivos, agora, env.retencaoOrfasDias)) {
    try {
      if (await apagarMidiaSeOrfa(urlDaMidia(nome))) apagados++;
    } catch (e) {
      console.error('[limpeza]', nome, e);
    }
  }
  return apagados;
}
