import type { Perfil } from './tipos.js';

/**
 * Modo preguiçoso: grava direto, sem passar pela tela de confirmação.
 * Só grava se a interpretação da IA veio completa (`completa`); caso contrário o
 * usuário precisa ver e corrigir. Retorna `undefined` quando não gravou.
 */
export async function gravarSePreguicoso<T>(
  perfil: Pick<Perfil, 'modo_preguicoso'>,
  completa: boolean,
  gravar: () => Promise<T>,
): Promise<T | undefined> {
  if (!perfil.modo_preguicoso || !completa) return undefined;
  return gravar();
}
