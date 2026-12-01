import { useCallback, useState } from 'react';

interface Pendente<I, C> {
  interpretacao: I;
  /** Dia escolhido no calendário; repassado ao confirmar. */
  criadoEm: string | undefined;
  extra?: C;
}

interface Opcoes<I> {
  /** O resultado da IA já veio gravado (modo preguiçoso): pula a confirmação. */
  foiGravado: (resultado: I) => boolean;
  /** Recebe o resultado já gravado, para quem quiser avisar o que foi gravado. */
  aoGravar: (resultado: I) => Promise<void>;
  aoFalhar: (erro: unknown) => void;
}

/**
 * Parte genérica do fluxo IA → confirmação: overlay de carregamento, chamada à IA e
 * o resultado pendente. O que é específico de cada domínio (confirmar, extras) fica em quem usa.
 */
export function useFluxoIA<I, C = undefined>({ foiGravado, aoGravar, aoFalhar }: Opcoes<I>) {
  const [pendente, setPendente] = useState<Pendente<I, C> | null>(null);
  const [textoCarregando, setTextoCarregando] = useState<string | null>(null);

  const executar = useCallback(
    async (texto: string, criadoEm: string | undefined, chamada: () => Promise<I>) => {
      setTextoCarregando(texto);
      try {
        const resultado = await chamada();
        if (foiGravado(resultado)) await aoGravar(resultado);
        else setPendente({ interpretacao: resultado, criadoEm });
      } catch (falha: unknown) {
        aoFalhar(falha);
      } finally {
        setTextoCarregando(null);
      }
    },
    [foiGravado, aoGravar, aoFalhar],
  );

  const abrir = useCallback(
    (interpretacao: I, criadoEm: string | undefined, extra?: C) => setPendente({ interpretacao, criadoEm, extra }),
    [],
  );
  const fechar = useCallback(() => setPendente(null), []);

  return { pendente, textoCarregando, executar, abrir, fechar };
}
