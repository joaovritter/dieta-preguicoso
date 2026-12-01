CREATE TABLE historico_peso (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  peso_kg       NUMERIC(6,2) NOT NULL CHECK (peso_kg BETWEEN 20 AND 400),
  registrado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_historico_peso_user ON historico_peso (user_id, registrado_em DESC);

-- semente: um ponto por usuário com peso preenchido, com o peso atual
INSERT INTO historico_peso (user_id, peso_kg, registrado_em)
SELECT id, peso_kg, created_at FROM users WHERE peso_kg IS NOT NULL AND peso_kg BETWEEN 20 AND 400;
