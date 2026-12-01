CREATE TABLE entradas_atividade (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tipo_entrada    tipo_entrada NOT NULL,          -- reaproveita o ENUM existente
  descricao_bruta TEXT NOT NULL DEFAULT '',       -- texto digitado ou transcrição do áudio
  midia_url       TEXT,                           -- print guardado (mesma retenção da comida)
  criado_em       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE atividades (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  entrada_id     UUID REFERENCES entradas_atividade(id) ON DELETE CASCADE, -- null p/ integração futura
  origem         TEXT NOT NULL DEFAULT 'manual',  -- futuro: 'strava', 'garmin'...
  tipo           TEXT NOT NULL,                   -- slug do catálogo (ex.: 'corrida')
  nome           TEXT NOT NULL,                   -- como a pessoa chamou ("corrida na esteira")
  duracao_min    INT NOT NULL CHECK (duracao_min BETWEEN 1 AND 1440),
  esforco        SMALLINT CHECK (esforco BETWEEN 0 AND 10),
  fc_media       SMALLINT CHECK (fc_media BETWEEN 40 AND 230),
  distancia_km   NUMERIC(6,2) CHECK (distancia_km > 0),
  kcal_aparelho  NUMERIC(7,1) CHECK (kcal_aparelho >= 0), -- lido do print, se houver
  kcal_aparelho_ativas BOOLEAN,                   -- true = "ativas"; false/null = total (desconta repouso)
  kcal           NUMERIC(7,1) NOT NULL CHECK (kcal >= 0),  -- líquido (acima do repouso)
  metodo_calculo TEXT NOT NULL CHECK (metodo_calculo IN ('aparelho','frequencia_cardiaca','met')),
  perfil_usado   JSONB NOT NULL,                  -- {peso_kg, idade, sexo, altura_cm, tmb}
  realizada_em   TIMESTAMPTZ NOT NULL,            -- define o dia da atividade
  criado_em      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_atividades_user_data ON atividades (user_id, realizada_em DESC);
