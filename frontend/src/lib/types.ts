// Tipos copiados de docs/api-contract.md — fonte da verdade.

export interface Refeicao {
  id: string;
  nome: string;
  inicio: string;
  fim: string;
}
export type TipoEntrada = 'foto' | 'audio' | 'texto';
export type Objetivo = 'perder_peso' | 'manter' | 'ganhar_massa';
export type Sexo = 'M' | 'F';

export interface Alimento {
  nome: string;
  quantidade_estimada: string;
  calorias: number;
  carboidrato_g: number;
  proteina_g: number;
  gordura_g: number;
}

export interface Perfil {
  id: string;
  email: string;
  nome: string;
  tag: string;
  sexo: Sexo | null;
  idade: number | null;
  peso_kg: number | null;
  altura_cm: number | null;
  objetivo: Objetivo;
  meta_calorias: number;
  meta_carboidrato_g: number;
  meta_proteina_g: number;
  meta_gordura_g: number;
  meta_agua_ml: number;
  /** Os 3 botões rápidos de água, iguais em todos os aparelhos da conta. */
  presets_agua_ml: number[];
  metas_automaticas: boolean;
  modo_preguicoso: boolean;
  timezone: string;
  foto_url: string | null;
  esconder_comentarios_perfil: boolean;
  criado_em: string;
}

export interface Registro {
  id: string;
  tipo_entrada: TipoEntrada;
  refeicao_id: string;
  refeicao_nome: string;
  descricao_bruta: string;
  midia_url: string | null;
  alimentos_detectados: Alimento[];
  calorias_total: number;
  carboidrato_total_g: number;
  proteina_total_g: number;
  gordura_total_g: number;
  criado_em: string;
}

export interface Totais {
  calorias: number;
  carboidrato_g: number;
  proteina_g: number;
  gordura_g: number;
}

/** Alimentos que a IA ligou a uma refeição. */
export interface GrupoInterpretado {
  refeicao_sugerida: Refeicao;
  alimentos: Alimento[];
  totais: Totais;
}

/** Resultado de uma interpretação da IA, ainda não gravada. Sempre há pelo menos 1 grupo. */
export interface Interpretacao {
  tipo_entrada: TipoEntrada;
  descricao_bruta: string;
  midia_url: string | null;
  grupos: GrupoInterpretado[];
  /** Presente só quando o perfil tem modo_preguicoso=true e há alimentos: um registro por grupo, já gravados. */
  registros?: Registro[];
}

export interface Autenticacao {
  token: string;
  perfil: Perfil;
}

export interface Metrica {
  consumido: number;
  meta: number;
  percentual: number;
  restante: number;
  excedido: number;
}

export interface ResumoDia {
  data: string;
  calorias: Metrica;
  carboidrato_g: Metrica;
  proteina_g: Metrica;
  gordura_g: Metrica;
  agua_ml: Metrica;
  refeicoes: Array<{ refeicao_id: string; refeicao_nome: string; calorias: number; quantidade_registros: number }>;
}

export interface DiaSemana {
  data: string;
  calorias: number;
  meta_calorias: number;
  percentual: number;
  tem_registro: boolean;
}

export interface ResumoSemana {
  dias: DiaSemana[];
}

export interface GrupoRefeicao {
  refeicao_id: string;
  refeicao_nome: string;
  calorias: number;
  registros: Registro[];
}

export interface RegistrosDoDia {
  data: string;
  refeicoes: GrupoRefeicao[];
}

export interface RegistroAgua {
  id: string;
  quantidade_ml: number;
  criado_em: string;
}

export interface EntradaPerfil {
  nome?: string;
  sexo?: Sexo | null;
  idade?: number | null;
  peso_kg?: number | null;
  altura_cm?: number | null;
  objetivo?: Objetivo;
  meta_calorias?: number;
  meta_carboidrato_g?: number;
  meta_proteina_g?: number;
  meta_gordura_g?: number;
  meta_agua_ml?: number;
  presets_agua_ml?: number[];
  metas_automaticas?: boolean;
  modo_preguicoso?: boolean;
  esconder_comentarios_perfil?: boolean;
  /** Nunca editado na tela — sincronizado automaticamente com o fuso do aparelho. */
  timezone?: string;
}

export interface EntradaConfirmacao {
  tipo_entrada: TipoEntrada;
  descricao_bruta: string;
  midia_url: string | null;
  criado_em?: string;
  grupos: Array<{ refeicao_id: string; alimentos: Alimento[] }>;
}

/* ---- rede social ---- */

export interface PerfilPublico {
  id: string;
  nome: string;
  tag: string;
  /** "joao#0427" */
  nome_tag: string;
  objetivo: Objetivo;
  foto_url: string | null;
  total_posts: number;
  /** Mesmo valor usado como "seguidores" e "seguindo" no perfil — não existe follow assimétrico. */
  total_amigos: number;
}

/** Como o dia fechou em relação à meta de calorias. `na_meta` = entre 90% e 110%. */
export type StatusDia = 'sem_registro' | 'abaixo' | 'na_meta' | 'acima';

export interface ProgressoDia {
  data: string;
  calorias: number;
  meta_calorias: number;
  percentual: number;
  status: StatusDia;
  quantidade_registros: number;
}

/** Uma refeição de alguém, do jeito que aparece no feed. */
export interface Post {
  id: string;
  autor: PerfilPublico;
  refeicao_id: string;
  refeicao_nome: string;
  descricao_bruta: string;
  midia_url: string | null;
  alimentos_detectados: Alimento[];
  calorias_total: number;
  carboidrato_total_g: number;
  proteina_total_g: number;
  gordura_total_g: number;
  criado_em: string;
  curtidas: number;
  curti: boolean;
  comentarios: number;
  /** O usuário logado já salvou este registro. */
  salvo: boolean;
}

export interface Comentario {
  id: string;
  autor: PerfilPublico;
  texto: string;
  criado_em: string;
  posso_apagar: boolean;
}

/** Um comentário feito pelo próprio usuário, com o mínimo do post pra linkar de volta. */
export interface ComentarioComPost {
  id: string;
  texto: string;
  criado_em: string;
  post: {
    id: string;
    autor: PerfilPublico;
    descricao_bruta: string;
  };
}

export interface FeedComentarios {
  comentarios: ComentarioComPost[];
  /** `criado_em` do último comentário; passe em `?antes=` para pedir a próxima página. `null` = acabou. */
  proximo_antes: string | null;
}

/** Cópia privada de uma refeição (própria ou de um post visível), guardada na aba "Salvos" do perfil. */
export interface RefeicaoSalva {
  id: string;
  nome: string;
  alimentos: Alimento[];
  calorias_total: number;
  carboidrato_total_g: number;
  proteina_total_g: number;
  gordura_total_g: number;
  origem_registro_id: string | null;
  origem_autor_id: string | null;
  origem_autor_nome: string | null;
  criado_em: string;
}

export interface Feed {
  posts: Post[];
  /** `criado_em` do último post; passe em `?antes=` para a próxima página. `null` = acabou. */
  proximo_antes: string | null;
}

export interface MembroComProgresso {
  perfil: PerfilPublico;
  progresso_hoje: ProgressoDia;
}

export interface Grupo {
  id: string;
  nome: string;
  codigo_convite: string;
  quantidade_membros: number;
  sou_criador: boolean;
  criado_em: string;
  minha_posicao_semana: number | null;
}

export interface PedidoAmizade {
  id: string;
  perfil: PerfilPublico;
  criado_em: string;
}

export interface PedidosAmizade {
  recebidos: PedidoAmizade[];
  enviados: PedidoAmizade[];
}

export interface DetalheGrupo {
  grupo: Grupo;
  membros: MembroComProgresso[];
}

export interface CalendarioMes {
  mes: string;
  dias: ProgressoDia[];
}

/* ---- relatório mensal ---- */

export interface RelatorioRefeicao {
  refeicao_id: string;
  refeicao_nome: string;
  media_calorias: number;
  /** vs mês anterior, 1 casa; `null` quando o mês anterior não tinha essa refeição. */
  variacao_percentual: number | null;
}

export interface RelatorioDiaRefeicao {
  refeicao_id: string;
  refeicao_nome: string;
  calorias: number;
  descricao: string;
}

export interface RelatorioDia {
  data: string;
  calorias: number;
  refeicoes: RelatorioDiaRefeicao[];
}

export interface RelatorioMes {
  mes: string;
  media_calorias: number;
  por_refeicao: RelatorioRefeicao[];
  dias: RelatorioDia[];
}

export interface PontoPeso {
  peso_kg: number;
  registrado_em: string;
}

export type MetodoCalculo = 'aparelho' | 'frequencia_cardiaca' | 'met';

export interface Atividade {
  id: string;
  tipo: string;
  nome: string;
  origem: string;
  duracao_min: number;
  esforco: number | null;
  fc_media: number | null;
  distancia_km: number | null;
  kcal_aparelho: number | null;
  kcal_aparelho_ativas: boolean | null;
  kcal: number;
  metodo_calculo: MetodoCalculo;
  realizada_em: string;
  entrada_id: string | null;
}

export interface EntradaAtividade {
  id: string;
  tipo_entrada: TipoEntrada;
  descricao_bruta: string;
  midia_url: string | null;
  criado_em: string;
}

/** Atividade lida pela IA; `duracao_min` null = a confirmação exige o preenchimento. */
export interface AtividadeLida {
  tipo: string;
  nome: string;
  duracao_min: number | null;
  esforco: number | null;
  fc_media: number | null;
  distancia_km: number | null;
  kcal_aparelho: number | null;
  kcal_aparelho_ativas: boolean | null;
}

export interface InterpretacaoAtividade {
  tipo_entrada: TipoEntrada;
  descricao_bruta: string;
  midia_url: string | null;
  /** Prévia calculada; null onde falta a duração. */
  atividades: Array<AtividadeLida & { kcal: number | null; metodo_calculo: MetodoCalculo | null }>;
  /** Presente só quando o modo preguiçoso gravou (toda atividade com duração). */
  gravado?: { entrada: EntradaAtividade; atividades: Atividade[] };
}

/** Atividade enviada na prévia e na confirmação. */
export interface AtividadeEntrada {
  tipo: string;
  nome: string;
  duracao_min: number;
  esforco?: number | null;
  fc_media?: number | null;
  distancia_km?: number | null;
  kcal_aparelho?: number | null;
  kcal_aparelho_ativas?: boolean | null;
}

export interface EntradaConfirmacaoAtividade {
  tipo_entrada: TipoEntrada;
  descricao_bruta: string;
  midia_url?: string | null;
  realizada_em?: string;
  atividades: AtividadeEntrada[];
}

export interface SaldoDia {
  data: string;
  perfil_completo: boolean;
  peso_kg_usado: number | null;
  tmb: number | null;
  base_kcal: number | null;
  comeu: number;
  atividades: Atividade[];
  gasto_atividades: number;
  gasto_total: number | null;
  saldo: number | null;
}
