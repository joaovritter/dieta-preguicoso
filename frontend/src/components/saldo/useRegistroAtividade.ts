import { useCallback } from 'react';
import { api } from '../../lib/api';
import type { AtividadeEntrada, InterpretacaoAtividade } from '../../lib/types';
import { criadoEmParaDia } from '../../captura/retroativo';
import { useFluxoIA } from '../../captura/useFluxoIA';

const foiGravado = (resultado: InterpretacaoAtividade) => resultado.gravado !== undefined;

/**
 * Fluxo de registrar atividade (texto, áudio, print). Modo preguiçoso com tudo completo já vem
 * gravado e só recarrega; senão `pendente` abre a confirmação.
 */
export function useRegistroAtividade(data: string, aoGravar: () => Promise<void>, aoFalhar: (erro: unknown) => void) {
  const { pendente, textoCarregando, executar, fechar } = useFluxoIA<InterpretacaoAtividade>({
    foiGravado,
    aoGravar,
    aoFalhar,
  });
  const quando = () => criadoEmParaDia(data, new Date());

  const confirmar = useCallback(
    async (atividades: AtividadeEntrada[]) => {
      if (pendente === null) return;
      const { interpretacao } = pendente;
      await api.confirmarAtividades({
        tipo_entrada: interpretacao.tipo_entrada,
        descricao_bruta: interpretacao.descricao_bruta,
        midia_url: interpretacao.midia_url,
        realizada_em: pendente.criadoEm,
        atividades,
      });
      fechar();
      await aoGravar();
    },
    [pendente, fechar, aoGravar],
  );

  return {
    pendente: pendente?.interpretacao ?? null,
    textoCarregando,
    enviarTexto: (texto: string) => {
      const q = quando();
      return executar('interpretando o texto...', q, () => api.atividadeTexto(texto, q));
    },
    enviarAudio: (audio: Blob) => {
      const q = quando();
      return executar('transcrevendo o áudio...', q, () => api.atividadeAudio(audio, q));
    },
    enviarPrint: (arquivo: File) => {
      const q = quando();
      return executar('lendo o print...', q, () => api.atividadeFoto(arquivo, q));
    },
    confirmar,
    descartar: fechar,
  };
}
