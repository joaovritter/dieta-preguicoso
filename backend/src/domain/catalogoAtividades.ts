export type Categoria = 'cardio_continuo' | 'intermitente' | 'forca';

export const SLUGS_ATIVIDADE = [
  'musculacao',
  'corrida',
  'caminhada',
  'bike',
  'bike_ergometrica',
  'natacao',
  'crossfit',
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
  // 02054 / 02052 / 02050
  musculacao: { nome: 'musculação', categoria: 'forca', met: { leve: 3.5, moderado: 5.0, vigoroso: 6.0 } },
  // 12020 / 12050 / 12080
  corrida: { nome: 'corrida', categoria: 'cardio_continuo', met: { leve: 7.5, moderado: 9.3, vigoroso: 11.8 } },
  // 17152 / 17190 / 17220
  caminhada: { nome: 'caminhada', categoria: 'cardio_continuo', met: { leve: 2.8, moderado: 3.8, vigoroso: 5.5 } },
  // 01015 / 01016 / 01017
  bike: { nome: 'bike', categoria: 'cardio_continuo', met: { leve: 4.3, moderado: 7.0, vigoroso: 9.0 } },
  // 01214 / 01200 / 01270
  bike_ergometrica: { nome: 'bike ergométrica / spinning', categoria: 'cardio_continuo', met: { leve: 4.0, moderado: 6.8, vigoroso: 9.0 } },
  // 18240 / 18290 / 18230
  natacao: { nome: 'natação', categoria: 'cardio_continuo', met: { leve: 5.8, moderado: 8.0, vigoroso: 9.8 } },
  // 02035 / 02040 / 02214
  crossfit: { nome: 'crossfit / funcional', categoria: 'intermitente', met: { leve: 5.0, moderado: 7.5, vigoroso: 11.0 } },
  // — (leve: nossa escolha) / 15610 / 15605
  futebol: { nome: 'futebol', categoria: 'intermitente', met: { leve: 5.0, moderado: 7.0, vigoroso: 9.5 } },
  // 15720 / 15710 / 15711
  volei: { nome: 'vôlei', categoria: 'intermitente', met: { leve: 3.0, moderado: 4.0, vigoroso: 6.0 } },
  // 15070 / 15050 / 15040
  basquete: { nome: 'basquete', categoria: 'intermitente', met: { leve: 5.0, moderado: 6.0, vigoroso: 8.0 } },
  // 15685 / 15675 / 15690
  tenis: { nome: 'tênis', categoria: 'intermitente', met: { leve: 4.5, moderado: 6.8, vigoroso: 8.0 } },
  // sem código (nossa escolha; aprox. 15685/15680 e 15725)
  beach_tennis: { nome: 'beach tennis', categoria: 'intermitente', met: { leve: 4.5, moderado: 6.0, vigoroso: 8.0 } },
  // 03040 / 03030 / 03031
  danca: { nome: 'dança', categoria: 'cardio_continuo', met: { leve: 3.0, moderado: 5.5, vigoroso: 9.8 } },
  // 02150 / 02155 / 02160
  yoga: { nome: 'yoga', categoria: 'intermitente', met: { leve: 2.3, moderado: 3.0, vigoroso: 4.0 } },
  // 02103 / 02105 / (sem valor maior)
  pilates: { nome: 'pilates', categoria: 'intermitente', met: { leve: 1.8, moderado: 2.8, vigoroso: 2.8 } },
  // 15425 / 15430 / 15433
  luta: { nome: 'luta / artes marciais', categoria: 'intermitente', met: { leve: 5.3, moderado: 10.3, vigoroso: 11.3 } },
  // 02071 / 02070 / 02073
  remo: { nome: 'remo', categoria: 'cardio_continuo', met: { leve: 5.0, moderado: 7.3, vigoroso: 11.0 } },
  // — (leve: nossa escolha) / 02048 / 02049
  eliptico: { nome: 'elíptico', categoria: 'cardio_continuo', met: { leve: 4.0, moderado: 5.0, vigoroso: 9.0 } },
  // 17133 / 17131 / 17134
  escada: { nome: 'escada', categoria: 'cardio_continuo', met: { leve: 4.5, moderado: 6.8, vigoroso: 9.3 } },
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
