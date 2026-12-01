const PADRAO = /^\d+([.,]\d+)?$/;

export function lerPeso(texto: string): number | null {
  const limpo = texto.trim();
  if (!PADRAO.test(limpo)) return null;
  const valor = Math.round(Number(limpo.replace(',', '.')) * 10) / 10;
  return valor >= 20 && valor <= 400 ? valor : null;
}

export function dominioDoPeso(pesos: number[]): [number, number] {
  return [Math.floor(Math.min(...pesos)) - 1, Math.ceil(Math.max(...pesos)) + 1];
}
