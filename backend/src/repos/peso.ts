import { consultar, consultarUm } from "../db/index.js";
import type { Pesagem } from "../domain/peso.js";
import { COLUNAS, type LinhaUsuario } from "./usuarios.js";

export async function listarPesagens(userId: string): Promise<Pesagem[]> {
  return consultar<Pesagem>(
    `SELECT peso_kg, registrado_em FROM historico_peso
     WHERE user_id = $1 ORDER BY registrado_em ASC`,
    [userId],
  );
}

/** Ponto e `users.peso_kg` num único statement: nunca existe um sem o outro. */
export async function registrarPesagem(
  userId: string,
  pesoKg: number,
): Promise<LinhaUsuario> {
  const linha = await consultarUm<LinhaUsuario>(
    `WITH ponto AS (
       INSERT INTO historico_peso (user_id, peso_kg) VALUES ($1, $2) RETURNING user_id
     )
     UPDATE users SET peso_kg = $2
     WHERE id = (SELECT user_id FROM ponto)
     RETURNING ${COLUNAS}`,
    [userId, pesoKg],
  );
  if (!linha) throw new Error("usuário não encontrado");
  return linha;
}
