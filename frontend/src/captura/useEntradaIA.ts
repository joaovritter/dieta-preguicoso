import { useCallback } from 'react';
import { api } from '../lib/api';
import type { EntradaConfirmacao, Interpretacao } from '../lib/types';
import { useFluxoIA } from './useFluxoIA';
import { avisoDeGravados } from './aviso';

const foiGravadoComida = (resultado: Interpretacao) => (resultado.registros?.length ?? 0) > 0;

interface Entrada {
  interpretacao: Interpretacao | null;
  textoCarregando: string | null;
  /** A confirmação aberta veio das refeições salvas (não da IA). */
  daSalva: boolean;
  prepararSalva: (interpretacao: Interpretacao, criadoEm?: string) => void;
  enviarFoto: (arquivo: File, criadoEm?: string) => Promise<void>;
  enviarAudio: (audio: Blob, criadoEm?: string) => Promise<void>;
  enviarTexto: (texto: string, criadoEm?: string) => Promise<void>;
  confirmar: (entrada: EntradaConfirmacao, salvar?: boolean) => Promise<void>;
  descartar: () => void;
}

/**
 * Fluxo das três entradas. Quando o perfil está em modo preguiçoso a API já devolve
 * `registros` gravados — nesse caso pulamos a confirmação e avisamos o que foi gravado.
 */
export function useEntradaIA(
  aoGravar: () => Promise<void>,
  aoFalhar: (erro: unknown) => void,
  aoAvisar: (mensagem: string) => void,
): Entrada {
  const gravouDireto = useCallback(
    async (resultado: Interpretacao) => {
      aoAvisar(avisoDeGravados(resultado.registros ?? []));
      await aoGravar();
    },
    [aoAvisar, aoGravar],
  );

  const { pendente, textoCarregando, executar, abrir, fechar } = useFluxoIA<Interpretacao, { daSalva: boolean }>({
    foiGravado: foiGravadoComida,
    aoGravar: gravouDireto,
    aoFalhar,
  });

  const confirmar = useCallback(
    async (entrada: EntradaConfirmacao, salvar = false) => {
      const { registros } = await api.confirmar({ ...entrada, criado_em: entrada.criado_em ?? pendente?.criadoEm });
      fechar();
      await aoGravar();
      if (!salvar) return;
      // Os registros já existem: falhar aqui só avisa, não desfaz nem trava a confirmação.
      try {
        for (const registro of registros) await api.salvarRefeicao(registro.id);
      } catch {
        aoFalhar(new Error('registro criado, mas não deu para salvar a refeição'));
      }
    },
    [aoGravar, aoFalhar, pendente, fechar],
  );

  return {
    interpretacao: pendente?.interpretacao ?? null,
    textoCarregando,
    daSalva: pendente?.extra?.daSalva ?? false,
    prepararSalva: (interpretacao, criadoEm) => abrir(interpretacao, criadoEm, { daSalva: true }),
    enviarFoto: (arquivo, criadoEm) =>
      executar('analisando a foto...', criadoEm, () => api.registroFoto(arquivo, criadoEm)),
    enviarAudio: (audio, criadoEm) =>
      executar('transcrevendo o áudio...', criadoEm, () => api.registroAudio(audio, criadoEm)),
    enviarTexto: (texto, criadoEm) =>
      executar('interpretando o texto...', criadoEm, () => api.registroTexto(texto, criadoEm)),
    confirmar,
    descartar: fechar,
  };
}
