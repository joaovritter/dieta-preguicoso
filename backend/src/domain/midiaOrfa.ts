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

/** Nome gerado pelo upload: `<uuid>.<ext>`. Qualquer outra coisa na pasta não é nossa. */
const NOME_DE_UPLOAD = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.[a-z0-9]{1,8}$/;

export function ehNomeDeUpload(nome: string): boolean {
  return NOME_DE_UPLOAD.test(nome);
}
