-- Índices parciais para as checagens "alguma linha referencia esta mídia?"
-- (confirmar, apagar, foto de perfil e limpeza diária).
CREATE INDEX IF NOT EXISTS idx_registros_midia_url ON registros_alimentares (midia_url) WHERE midia_url IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_entradas_atividade_midia_url ON entradas_atividade (midia_url) WHERE midia_url IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_foto_url ON users (foto_url) WHERE foto_url IS NOT NULL;
