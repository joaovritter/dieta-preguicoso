import type { GrupoLido } from '../domain/gruposRefeicao.js';
import type { AtividadeLida } from './parseAtividade.js';

export interface ResultadoVisao {
  grupos: GrupoLido[];
  descricao: string;
}

export interface ResultadoAudio {
  /** O que a pessoa falou. Vira a `descricao_bruta` do registro. */
  transcricao: string;
  grupos: GrupoLido[];
}

export interface ResultadoVisaoAtividade {
  atividades: AtividadeLida[];
  descricao: string;
}

export interface ResultadoAudioAtividade {
  transcricao: string;
  atividades: AtividadeLida[];
}

/**
 * O que o app precisa de uma IA. Cada provedor resolve do seu jeito — a OpenAI
 * transcreve o áudio num passo e interpreta noutro; o Gemini faz tudo numa chamada.
 */
export interface ProvedorIA {
  interpretarTexto(texto: string, refeicoes: string[]): Promise<GrupoLido[]>;
  interpretarImagem(base64: string, mimetype: string, refeicoes: string[]): Promise<ResultadoVisao>;
  interpretarAudio(caminho: string, mimetype: string, refeicoes: string[]): Promise<ResultadoAudio>;
  interpretarAtividadeTexto(texto: string): Promise<AtividadeLida[]>;
  interpretarAtividadeImagem(base64: string, mimetype: string): Promise<ResultadoVisaoAtividade>;
  interpretarAtividadeAudio(caminho: string, mimetype: string): Promise<ResultadoAudioAtividade>;
}
