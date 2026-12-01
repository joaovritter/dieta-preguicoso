import { consultarUm } from '../db/index.js';

/** Algum registro, entrada de atividade ou foto de perfil já aponta para esse arquivo? */
export async function midiaJaReferenciada(url: string): Promise<boolean> {
  const r = await consultarUm<{ existe: boolean }>(
    `SELECT (EXISTS (SELECT 1 FROM registros_alimentares WHERE midia_url = $1)
          OR EXISTS (SELECT 1 FROM entradas_atividade WHERE midia_url = $1)
          OR EXISTS (SELECT 1 FROM users WHERE foto_url = $1)) AS existe`,
    [url],
  );
  return r?.existe ?? false;
}
