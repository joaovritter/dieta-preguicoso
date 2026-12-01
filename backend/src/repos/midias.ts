import { readdir, stat, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import type { PoolClient } from 'pg';
import { consultarUm, transacao } from '../db/index.js';
import { arquivosVencidos } from '../domain/midiaOrfa.js';
import { env } from '../env.js';
import { DIR_UPLOADS, caminhoDaMidia, urlDaMidia } from '../lib/uploads.js';

/**
 * Trava, até o fim da transação, quem mais mexer na mesma `midia_url`. Todo caminho que
 * confere "ninguém referencia" e depois grava ou apaga a referência/o arquivo toma esta
 * trava antes de conferir — sem ela, dois confirmar simultâneos passam juntos pela checagem.
 */
export async function travarMidia(c: PoolClient, url: string): Promise<void> {
  await c.query('SELECT pg_advisory_xact_lock(hashtext($1))', [url]);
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
 * Apaga o arquivo se nenhuma linha o referencia. Confere sob a trava da URL e apaga ainda
 * dentro da seção crítica: um confirmar concorrente espera a trava e, ao conferir
 * `midiaExiste`, já vê o arquivo sumido (400), em vez de gravar uma referência para um
 * arquivo que está prestes a ser apagado. Devolve true se apagou.
 */
export async function apagarMidiaSeOrfa(url: string): Promise<boolean> {
  const caminho = caminhoDaMidia(url);
  if (!caminho) return false;
  return transacao(async (c) => {
    await travarMidia(c, url);
    if (await midiaJaReferenciada(url, c)) return false;
    await unlink(caminho);
    return true;
  });
}

/**
 * Varre DIR_UPLOADS e apaga arquivos com mais de `retencaoOrfasDias` que nenhuma linha
 * referencia (uploads de interpretações descartadas). Devolve quantos foram apagados.
 */
export async function limparMidiasOrfas(agora: Date = new Date()): Promise<number> {
  const nomes = await readdir(DIR_UPLOADS);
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
