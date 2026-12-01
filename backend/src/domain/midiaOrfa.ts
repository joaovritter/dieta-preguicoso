const UM_DIA_MS = 24 * 60 * 60 * 1000;

/** Nomes cujo mtime está além da janela de `dias`. Puro: não toca disco nem banco. */
export function arquivosVencidos(
  arquivos: readonly { nome: string; mtime: Date }[],
  agora: Date,
  dias: number,
): string[] {
  const limite = agora.getTime() - dias * UM_DIA_MS;
  return arquivos.filter((a) => a.mtime.getTime() < limite).map((a) => a.nome);
}
