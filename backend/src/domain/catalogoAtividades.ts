export type Categoria = 'cardio_continuo' | 'intermitente' | 'forca';

export const SLUGS_ATIVIDADE = [
  'musculacao',
  'corrida',
  'caminhada',
  'esteira',
  'bike',
  'bike_ergometrica',
  'natacao',
  'crossfit',
  'hyrox',
  'futebol',
  'volei',
  'basquete',
  'tenis',
  'beach_tennis',
  'danca',
  'yoga',
  'pilates',
  'luta',
  'remo',
  'eliptico',
  'escada',
  'escada_simulada',
  'trilha',
  'skate',
  'surfe',
  'hidroginastica',
  'alongamento',
  'exercicio_generico',
] as const;

export type SlugAtividade = (typeof SLUGS_ATIVIDADE)[number];

interface EntradaCatalogo {
  nome: string;
  categoria: Categoria;
  met: { leve: number; moderado: number; vigoroso: number };
}

/** METs brutos do Compendium 2024 (docs/referencias-gasto.md); o repouso é descontado no cálculo. */
export const CATALOGO: Record<SlugAtividade, EntradaCatalogo> = {
  // 02054 (teto leve) / sessão inteira com descanso (nossa escolha; Mitchell 2024, Phillips & Ziuraitis) / 02052 (teto)
  musculacao: { nome: 'musculação', categoria: 'forca', met: { leve: 3.0, moderado: 4.0, vigoroso: 5.0 } },
  // 12020 / 12050 / 12080
  corrida: { nome: 'corrida', categoria: 'cardio_continuo', met: { leve: 7.5, moderado: 9.3, vigoroso: 11.8 } },
  // 17152 / 17190 / 17220
  caminhada: { nome: 'caminhada', categoria: 'cardio_continuo', met: { leve: 2.8, moderado: 3.8, vigoroso: 5.5 } },
  // 17349 / 17355 / 17361 (esteira 0%; inclinação não entra no cálculo)
  esteira: { nome: 'esteira', categoria: 'cardio_continuo', met: { leve: 3.0, moderado: 3.8, vigoroso: 5.8 } },
  // 01015 / 01016 / 01017
  bike: { nome: 'bike', categoria: 'cardio_continuo', met: { leve: 4.3, moderado: 7.0, vigoroso: 9.0 } },
  // 01214 / 01200 / 01270
  bike_ergometrica: { nome: 'bike ergométrica / spinning', categoria: 'cardio_continuo', met: { leve: 4.0, moderado: 6.8, vigoroso: 9.0 } },
  // 18240 / — (moderado: nossa escolha; 18290 = 8,0 é crawl contínuo) / 18230
  natacao: { nome: 'natação', categoria: 'cardio_continuo', met: { leve: 5.8, moderado: 7.0, vigoroso: 9.8 } },
  // Willis 2019 (aula HIFT medida: 8,5 ± 1,4; faixa 5,5–11,6): leve = piso da faixa, moderado ≈ média, vigoroso = nossa escolha
  crossfit: { nome: 'crossfit / funcional', categoria: 'intermitente', met: { leve: 5.5, moderado: 8.0, vigoroso: 10.0 } },
  // — (nossa escolha; Brandt 2025 mediu só FC; corrida moderada + estações funcionais)
  hyrox: { nome: 'hyrox', categoria: 'intermitente', met: { leve: 6.5, moderado: 8.5, vigoroso: 10.5 } },
  // — (leve: nossa escolha) / 15610 (Poulios 2026: 6,7 medido) / — (vigoroso: nossa escolha; 15605 = 9,5 é competitivo)
  futebol: { nome: 'futebol', categoria: 'intermitente', met: { leve: 5.0, moderado: 7.0, vigoroso: 8.5 } },
  // 15720 / 15710 / 15711
  volei: { nome: 'vôlei', categoria: 'intermitente', met: { leve: 3.0, moderado: 4.0, vigoroso: 6.0 } },
  // 15070 / 15050 / 15040
  basquete: { nome: 'basquete', categoria: 'intermitente', met: { leve: 5.0, moderado: 6.0, vigoroso: 8.0 } },
  // 15685 / 15680 / 15690
  tenis: { nome: 'tênis', categoria: 'intermitente', met: { leve: 4.5, moderado: 6.0, vigoroso: 8.0 } },
  // sem código (nossa escolha; aprox. 15685/15680 e 15725)
  beach_tennis: { nome: 'beach tennis', categoria: 'intermitente', met: { leve: 4.5, moderado: 6.0, vigoroso: 8.0 } },
  // 03040 / 03033 / 02006
  danca: { nome: 'dança', categoria: 'cardio_continuo', met: { leve: 3.0, moderado: 5.0, vigoroso: 8.0 } },
  // 02150 / 02155 / 02160
  yoga: { nome: 'yoga', categoria: 'intermitente', met: { leve: 2.3, moderado: 3.0, vigoroso: 4.0 } },
  // 02103 / 02105 / (sem valor maior)
  pilates: { nome: 'pilates', categoria: 'intermitente', met: { leve: 1.8, moderado: 2.8, vigoroso: 2.8 } },
  // 15425 / — (nossa escolha; 15430 = 10,3 é ritmo de atleta) / — (nossa escolha; Crisafulli 2009: 9,4)
  luta: { nome: 'luta / artes marciais', categoria: 'intermitente', met: { leve: 5.3, moderado: 7.5, vigoroso: 9.5 } },
  // 02071 / 02070 / — (vigoroso: nossa escolha; 02074 = 11,0 é 150–199 W)
  remo: { nome: 'remo', categoria: 'cardio_continuo', met: { leve: 5.0, moderado: 7.3, vigoroso: 10.0 } },
  // — (leve: nossa escolha) / 02048 / 02049
  eliptico: { nome: 'elíptico', categoria: 'cardio_continuo', met: { leve: 4.0, moderado: 5.0, vigoroso: 9.0 } },
  // 17133 / 17131 / 17134
  escada: { nome: 'escada', categoria: 'cardio_continuo', met: { leve: 4.5, moderado: 6.8, vigoroso: 9.3 } },
  // — (leve: nossa escolha, = escada 17131) / 02065 / 02065 (valor único)
  escada_simulada: { nome: 'escada simulada (stairmaster)', categoria: 'cardio_continuo', met: { leve: 6.8, moderado: 9.3, vigoroso: 9.3 } },
  // 17081 / 17082 / 17035
  trilha: { nome: 'trilha', categoria: 'cardio_continuo', met: { leve: 3.8, moderado: 5.3, vigoroso: 7.0 } },
  // 15580 / 15580 / 15582
  skate: { nome: 'skate', categoria: 'intermitente', met: { leve: 5.0, moderado: 5.0, vigoroso: 6.0 } },
  // 18220 / 18222 / 18221
  surfe: { nome: 'surfe', categoria: 'intermitente', met: { leve: 3.0, moderado: 5.0, vigoroso: 6.8 } },
  // 18356 / 18355 / 18358
  hidroginastica: { nome: 'hidroginástica', categoria: 'intermitente', met: { leve: 3.8, moderado: 5.5, vigoroso: 7.5 } },
  // 02101 (valor único)
  alongamento: { nome: 'alongamento', categoria: 'intermitente', met: { leve: 2.3, moderado: 2.3, vigoroso: 2.3 } },
  // sem equivalente (nossa escolha; ref. academia geral 02060 = 5,5)
  exercicio_generico: { nome: 'exercício genérico', categoria: 'intermitente', met: { leve: 3.5, moderado: 5.0, vigoroso: 8.0 } },
};

/** Slug fora do catálogo vira `exercicio_generico`. */
export function slugOuGenerico(s: string): SlugAtividade {
  return (SLUGS_ATIVIDADE as readonly string[]).includes(s) ? (s as SlugAtividade) : 'exercicio_generico';
}
