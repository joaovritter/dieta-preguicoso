# Saldo: atividades físicas e déficit calórico real

Módulo novo, isolado da dieta. A pessoa registra o que fez para se mexer (musculação,
corrida, caminhada, qualquer esporte) do mesmo jeito preguiçoso da comida: texto livre,
áudio ou print da galeria. A IA lê, o app calcula as kcal com fórmula validada, e a aba
**saldo** mostra o déficit ou superávit real do dia: comeu − (base parada + atividades).

## Por que

Quem faz dieta quer saber o balanço de verdade do dia, contando o treino. A tela inicial
responde outra pergunta ("quanto falta para a meta da dieta") e deve continuar assim.
Treino é opcional: dia sem atividade também tem saldo (só a base parada).

## Objetivos

- Registrar uma ou várias atividades por mensagem ("treinei 1h e corri 30 min" → 2), ou
  uma por vez ao longo do dia.
- Kcal de cada atividade por **conta determinística** com base publicada — nunca chute da IA.
- Aba **saldo**: comeu × gastou × saldo do dia, navegável por dia (inclusive passados).
- Detalhe de cada atividade com dados, método de cálculo e o que a pessoa mandou.
- Estrutura que aceite, no futuro, atividades no feed social e integrações (Strava,
  relógio) sem refazer o modelo.

## Entrada: texto livre, não formulário

Decisão do usuário. Uma caixa de texto livre com placeholder de exemplo, mais áudio e print —
as três entradas funcionam igual (manda, a IA organiza), como na comida. Formulário obrigaria
preencher e salvar uma atividade por vez; o texto livre aceita "treinei 1h e corri 30 min" numa
frase. Os campos estruturados aparecem **depois**, na confirmação e no detalhe, já preenchidos,
só para corrigir.

## Não-objetivos (agora)

- Atividades no feed, ranking ou perfil público.
- Integração direta com Strava/relógio/Google Fit (só print).
- Passos do dia, gráfico semanal/mensal de déficit, metas de treino.

## Anti-objetivos

- **Mexer na dieta.** Meta de calorias, "saldo do dia" da tela inicial, resumos, calendário,
  relatório e social continuam idênticos. Se o módulo for apagado, a dieta funciona igual.
- **Número inventado.** Sem perfil completo não há gasto estimado; o app pede o perfil.
- **Contar o treino duas vezes.** A base do dia já cobre o tempo de treino em repouso; cada
  atividade soma só o gasto *acima* do repouso.

## Fronteira do módulo

Pensado como um serviço à parte dentro do mesmo app:

- Dependência num sentido só: **saldo lê da dieta** (kcal comidas no dia via
  `listarNoIntervalo`/agregado equivalente, e perfil para a TMB). **A dieta nunca importa
  nada do saldo.**
- Arquivos próprios em cada camada: `backend/src/routes/atividades.ts`,
  `routes/saldo.ts`, `repos/atividades.ts`, `domain/gasto.ts` (+ `gasto.test.ts`),
  `domain/catalogoAtividades.ts`, `ai/promptAtividade.ts`, `ai/parseAtividade.ts`
  (+ teste). Frontend: `pages/Saldo.tsx`, `pages/DetalheAtividadePage.tsx`,
  `components/saldo/*`.
- Pontos de contato com código existente, todos aditivos: montar as rotas em `app.ts`;
  métodos novos em `ProvedorIA` (`openai.ts`, `gemini.ts`); aba nova em
  `layout/abas.ts` + tab bar; chamada extra no job de limpeza de mídia em `index.ts`;
  seções novas em `docs/api-contract.md` e `docs/design.md`.
- Exceção deliberada: o modo preguiçoso vira regra compartilhada (seção própria abaixo).
- Histórico de peso é do **perfil** (não do saldo) e toca código existente: `routes/me.ts`
  (`PUT /api/me` grava ponto quando o peso muda; rotas `GET/POST /api/me/peso`),
  `repos/usuarios.ts` ou repo próprio `repos/peso.ts`, a lista do perfil ganha o item "peso"
  e a página `pages/perfil/PesoPage.tsx`.

## Abordagens consideradas

| | Como | Trade-off | Decisão |
|---|---|---|---|
| A | Espelhar `registros_alimentares`: um registro com a lista de atividades em JSONB, detalhe por índice | Menos código, padrão conhecido; mas atividade não existe sozinha — feed e integrações teriam que garimpar JSON ou migrar depois | Não |
| **B** | **Uma linha por atividade** (`atividades`) + tabela da entrada bruta (`entradas_atividade`) | Duas tabelas, modelo diferente da comida; em troca cada atividade tem id, colunas tipadas com CHECK, feed/integração viram consulta/insert simples | **Escolhida** pelo usuário: "não faz sentido limitar a ser igual o registro de comida; separação de interesses" |
| C | Reusar `registros_alimentares` com flag de tipo | Mexe em código e telas que funcionam | Descartada (anti-objetivo) |

## Modelo de dados (migration `010_atividades.sql`)

```sql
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
```

- `perfil_usado` congela os dados do corpo no registro: **emagrecer não muda atividades
  antigas**, só as próximas. Editar uma atividade recalcula com o `perfil_usado` dela.
- Apagar a última atividade de uma entrada apaga a entrada e o arquivo de mídia (mesma
  transação; arquivo removido depois do commit, como a comida faz).
- `origem` e `entrada_id` nullable são o único preparo para integrações: uma atividade do
  Strava entra como linha com `origem='strava'` e sem entrada. Nada além disso é construído.

## Cálculo

### Base do dia
`TMB` por Mifflin-St Jeor (mesma fórmula de `domain/nutricao.ts`, extraída/reusada sem
alterar o comportamento da dieta). `base_kcal = TMB × 1,2` (sedentário). A TMB de cada dia
usa o **peso daquele dia**, vindo do histórico de peso (seção abaixo); altura, idade e sexo
vêm do perfil atual.

### Histórico de peso (decisão do usuário: "o app deve começar a guardar")

Fica no domínio do **perfil**, não do saldo: o saldo só lê.

```sql
CREATE TABLE historico_peso (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  peso_kg       NUMERIC(6,2) NOT NULL CHECK (peso_kg BETWEEN 20 AND 400),
  registrado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_historico_peso_user ON historico_peso (user_id, registrado_em DESC);
-- semente: um ponto por usuário com peso preenchido, com o peso atual
INSERT INTO historico_peso (user_id, peso_kg, registrado_em)
SELECT id, peso_kg, created_at FROM users WHERE peso_kg IS NOT NULL;
```

- Grava um ponto sempre que `peso_kg` **muda** (`PUT /api/me` e onde mais o cadastro/
  onboarding definir peso). A pesagem e o novo `users.peso_kg` saem num único statement
  (CTE), então nunca existe ponto sem peso atualizado ou vice-versa. Mesmo peso reenviado
  pelo formulário não grava; o "registrar peso de hoje" grava sempre.
- **Peso de um dia** = último ponto com `registrado_em` até o fim daquele dia (fuso do
  perfil); se o dia é anterior ao primeiro ponto, usa o primeiro ponto; sem pontos, o atual.
- Migration separada (`009_historico_peso.sql`) antes da de atividades (`010_atividades.sql`):
  é do perfil e pode servir a outras coisas depois.
- **Tela `perfil → peso`** (`/perfil/peso`, subtela do perfil como dados/metas, sem tab bar):
  campo numérico "registrar peso de hoje" (sem IA — decisão do usuário: campo simples, a IA só
  traria risco de erro; sem escolher data) e, abaixo, gráfico de linha do peso ao longo do
  tempo com **recharts** (dependência nova; versão fixa e checada antes de instalar; cores do
  tema, claro/escuro). O campo de peso em dados pessoais continua e também grava no histórico.
- API: `GET /api/me/peso` → `200 { pontos: Array<{ peso_kg: number; registrado_em: string }> }`
  (ordem cronológica) · `POST /api/me/peso` `{ peso_kg }` → `201` ponto criado, e atualiza
  `users.peso_kg` na mesma transação (metas automáticas recalculam como hoje no `PUT /api/me`).
- Fora de escopo agora: registrar peso por IA, editar/apagar pesagens antigas, meta de peso.

### Kcal de uma atividade (líquido, acima do repouso)
Ordem de preferência, a primeira que se aplicar:

1. **Aparelho** — o print traz kcal. Se rotuladas "ativas", usa direto. Se total ou sem
   rótulo, subtrai o repouso do período: `kcal_aparelho − TMB/1440 × duracao_min`.
2. **Frequência cardíaca** (só tipos de categoria `cardio_continuo`: corrida, caminhada,
   bike, natação, remo, elíptico...) — Keytel et al. 2005, sem VO2max:
   - Homem: `kcal/min = (−55,0969 + 0,6309·FC + 0,1988·peso + 0,2017·idade) / 4,184`
   - Mulher: `kcal/min = (−20,4022 + 0,4472·FC − 0,1263·peso + 0,074·idade) / 4,184`
   - `kcal = max(kcal/min × duracao − TMB/1440 × duracao, 0)`
   - Musculação e esportes intermitentes com FC caem no método 3 (FC não acompanha o gasto).
3. **MET** (Compendium of Physical Activities 2024): `MET` do tipo na intensidade do esforço
   — 0–3 leve, 4–6 moderado, 7–10 vigoroso, sem esforço informado = moderado.
   `kcal = max((MET × 3,5 × peso / 200 − TMB/1440) × duracao, 0)`.
   `MET × 3,5 × peso/200` é o gasto bruto; subtrair o repouso real da pessoa (em vez de 1 MET
   padrão) dá o líquido e evita contar o repouso duas vezes. O Compendium não prescreve essa
   subtração: diz que o MET padrão (3,5 ml/kg/min) não reflete o gasto individual e que o RMR
   deve ser individualizado ("corrected METs", Kozey 2010). É escolha nossa, coerente com isso.
   Corrida com distância e duração pode usar o MET por velocidade do Compendium.

Arredondar kcal a 1 casa, como o resto do app.

### Catálogo (`domain/catalogoAtividades.ts`)
~25 tipos comuns (musculação, corrida, caminhada, bike, bike ergométrica/spinning, natação,
crossfit/funcional, futebol, vôlei, basquete, tênis, beach tennis, dança, yoga, pilates,
luta/artes marciais, remo, elíptico, escada, trilha, skate, surfe, hidroginástica,
alongamento, **exercício genérico**). Cada um: slug, nome, categoria
(`cardio_continuo` | `intermitente` | `forca`), MET leve/moderado/vigoroso, e o código do
Compendium de onde saiu cada valor (comentário). Tipo desconhecido → `exercicio_generico`.

### Validação da base (primeira tarefa do plano, antes de codar o cálculo)
O usuário pediu: confirmar que a conta é bem estruturada e validada (artigos, uso em outros
apps, referências). Checar: coeficientes de Keytel no artigo original
(doi 10.1080/02640410470001730089); valores de MET no Compendium 2024 (pacompendium.com);
se a subtração do repouso é a prática aceita; como apps conhecidos tratam kcal ativas vs
totais. Se a checagem confirmar, usa-se o acima; se apontar algo melhor, troca-se antes de
implementar e registra-se o motivo aqui.

**Resultado (2026-11-30):** confirmado, com um ajuste de texto. Detalhes e fontes em
`docs/referencias-gasto.md`, que também traz a tabela de MET fixada.
- Keytel 2005 (sem VO2max): coeficientes do spec conferidos na tese da autora (UCT 2004) e numa
  reprodução em patente; o PDF do artigo não foi acessível. Vale para cardio contínuo, esforço
  submáximo.
- Subtração do repouso: mantida, mas o Compendium não a prescreve (ver o item 3 do Cálculo,
  corrigido); o "10–35%" foi removido por não ter fonte.
- Apple/Garmin/Strava: ativas × total confirmado (Garmin só via transcrição de FAQ); regra "total
  ou sem rótulo → desconta repouso" mantida.
- MET: valores do Compendium 2024, com 8 células de escolha nossa marcadas (futebol leve,
  beach tennis, elíptico leve, exercício genérico).

### Saldo do dia
`gasto_total = base_kcal + Σ kcal das atividades do dia` ·
`saldo = comeu − gasto_total` (negativo = déficit). "Comeu" = soma de `calorias_total` dos
registros alimentares do dia no fuso do perfil — leitura só.

**O gasto total funciona como a meta de calorias da tela inicial** (decisão do usuário): é a
referência fixa do dia inteiro desde a primeira hora, e o que se come vai enchendo a barra
contra ela. Às 9h já se vê o déficit "se parar por aqui". Sem aviso de "parcial", sem caso
especial para dia sem comida (comeu 0 → déficit = gasto total, igual à tela inicial com
0/meta). Registrar atividade aumenta o gasto do dia na hora. Comer mais que o gasto passa
do fim da barra e o saldo vira superávit, como o "kcal a mais" da tela inicial.

## Modo preguiçoso como regra transversal

Decisão do usuário: o modo preguiçoso vale para **todo** módulo com entrada por IA, e todo
módulo novo herda dele. Hoje ele é um `if` dentro de `montarInterpretacao`
(`routes/registros.ts`) e, no cliente, uma checagem de `resultado.registro` em
`captura/useEntradaIA.ts` — feito só para a comida. Vira padrão:

- **Backend — `domain/modoPreguicoso.ts`:** um único ponto que decide e grava:
  ```ts
  /** Interpretou → se o perfil é preguiçoso e a interpretação está completa, grava já. */
  export async function gravarSePreguicoso<T>(
    perfil: Perfil, completa: boolean, gravar: () => Promise<T>,
  ): Promise<T | undefined>
  ```
  A comida passa a usar isso (`completa` = há ≥ 1 alimento — comportamento idêntico ao de hoje,
  coberto por teste). Atividades: `completa` = toda atividade tem `duracao_min`.
- **Contrato:** a resposta de interpretação traz o que foi gravado quando gravou. Comida mantém
  `registro?` (sem quebrar o contrato); atividades usam `gravado?: { entrada, atividades }`.
- **Frontend:** a parte genérica de `useEntradaIA` (overlay "analisando...", chamar a IA,
  "gravou → avisa e recarrega; senão → abre confirmação") vira um hook genérico
  `useFluxoIA<Interpretacao, Gravado>` em `captura/`, usado pela comida e pelas atividades.
  Só a confirmação e o "o que é gravado" variam por módulo.
- **Configurações:** o texto do interruptor passa de "sem confirmação" para deixar claro que
  vale para comida e atividades.
- **CLAUDE.md:** convenção nova — "todo módulo com entrada por IA usa `gravarSePreguicoso` e
  `useFluxoIA`; o modo preguiçoso vale para tudo".

Este é o único ponto em que o módulo toca código de dieta além de acréscimos: um refactor sem
mudança de comportamento, autorizado pelo usuário ("se não está pronto para receber outras
coisas, expanda").

## IA

`ProvedorIA` ganha:
```ts
interpretarAtividadeTexto(texto: string): Promise<AtividadeLida[]>;
interpretarAtividadeImagem(base64: string, mimetype: string): Promise<{ atividades: AtividadeLida[]; descricao: string }>;
interpretarAtividadeAudio(caminho: string, mimetype: string): Promise<{ transcricao: string; atividades: AtividadeLida[] }>;
```
`AtividadeLida = { tipo, nome, duracao_min|null, esforco|null, fc_media|null, distancia_km|null, kcal_aparelho|null, kcal_aparelho_ativas: boolean|null }`.
A IA **só extrai**; não calcula kcal. Prompt próprio em `ai/promptAtividade.ts` com a lista
de slugs do catálogo e a mesma blindagem contra instrução dentro da entrada que o prompt de
comida tem. Parsing/validação em `ai/parseAtividade.ts` com Zod; valores fora das faixas do
banco viram `null` em vez de erro. Duração ausente: a confirmação destaca o campo e exige
preenchimento antes de gravar.

## API (entra em `docs/api-contract.md`)

```ts
type MetodoCalculo = 'aparelho' | 'frequencia_cardiaca' | 'met';

interface Atividade {
  id: string; tipo: string; nome: string; origem: string;
  duracao_min: number; esforco: number | null; fc_media: number | null;
  distancia_km: number | null; kcal_aparelho: number | null; kcal_aparelho_ativas: boolean | null;
  kcal: number; metodo_calculo: MetodoCalculo; realizada_em: string;
  entrada_id: string | null;
}
interface EntradaAtividade { id: string; tipo_entrada: TipoEntrada; descricao_bruta: string; midia_url: string | null; criado_em: string; }
interface InterpretacaoAtividade {
  tipo_entrada: TipoEntrada; descricao_bruta: string; midia_url: string | null;
  atividades: Array<AtividadeLida & { kcal: number | null; metodo_calculo: MetodoCalculo | null }>; // prévia calculada
}
```

- `POST /api/atividades/texto` `{ texto, realizada_em? }` · `POST /api/atividades/foto`
  (multipart `arquivo` + `realizada_em?`) · `POST /api/atividades/audio` (idem) →
  `200 InterpretacaoAtividade`. Mesmos limites de arquivo e regra de data futura
  (`criadoEmValido`) dos registros de comida; mesmo limite de taxa da IA.
- `POST /api/atividades/confirmar`
  `{ tipo_entrada, descricao_bruta, midia_url?, realizada_em?, atividades: Array<{ tipo, nome, duracao_min, esforco?, fc_media?, distancia_km?, kcal_aparelho?, kcal_aparelho_ativas? }> }`
  → `201 { entrada: EntradaAtividade, atividades: Atividade[] }`. Kcal calculadas no servidor.
- `GET /api/atividades/:id` → `200 { atividade: Atividade, entrada: EntradaAtividade | null }`
- `POST /api/atividades/previa` `{ atividades: [mesmo formato do confirmar] }` →
  `200 { atividades: Array<{ kcal: number; metodo_calculo: MetodoCalculo }> }`. Conta pura, sem IA
  e sem gravar: a confirmação chama a cada edição (com debounce) para a kcal mostrada
  acompanhar a duração/esforço/FC. Única fonte da conta continua sendo o servidor.
- `PATCH /api/atividades/:id` `{ tipo?, nome?, duracao_min?, esforco?, fc_media?, distancia_km?, kcal_aparelho?, kcal_aparelho_ativas? }`
  → `200 Atividade` (recalcula com `perfil_usado`).
- `DELETE /api/atividades/:id` → `204`.
- `GET /api/saldo/dia?data=YYYY-MM-DD` →
  `200 { data, perfil_completo: boolean, peso_kg_usado: number|null, tmb: number|null, base_kcal: number|null, comeu: number, atividades: Atividade[], gasto_atividades: number, gasto_total: number|null, saldo: number|null }`.
- Perfil incompleto em `POST /api/atividades/*` → `400 PERFIL_INCOMPLETO` (código novo).
- Toda entrada validada com Zod; `404 NAO_ENCONTRADO` para atividade de outro usuário.

## Frontend

- **Aba** `saldo` em `layout/abas.ts` (`/saldo`), entre o `+` e `calendário`:
  `início · social · [+] · saldo · calendário · perfil`. Ícone lucide `Scale`. Itens da tab bar
  encolhem para caber 6 (≥ 44 px de alvo). O `+` continua só da comida.
- **Tela saldo** (layout B aprovado nos mockups, adaptado ao design "Sistema"):
  - `NavegacaoDia` com ‹ › e `?data=` como a tela inicial.
  - Cartão com três números: **comeu · gastou · saldo**.
  - Barra "gastou" empilhada: base + um segmento por atividade; barra "comeu" na mesma escala,
    lida como progresso contra o gasto ("1.200 / 2.770"), com a frase "déficit de X se parar
    por aqui" (ou "X kcal a mais" quando passar).
    Estilo das barras do `SaldoDia` da tela inicial; cores só do tema.
  - Na legenda da barra "gastou", ao lado de "base 2.050", um **chip discreto com o peso usado
    naquele dia** (ex.: `⚖ 82,4 kg ›`). Toque leva a `/perfil/peso`. É o atalho para acompanhar
    o peso e mostra de onde vem a base, sem ocupar espaço. A resposta de `GET /api/saldo/dia`
    ganha `peso_kg_usado: number | null`.
  - Lista de atividades (hairline): nome, "60 min · esforço 7" / "30 min · FC 152", kcal.
    Toque abre o detalhe.
  - Botão "registrar atividade" → texto livre (placeholder: *"treinei 1h de musculação pesado
    e corri 30 min, FC média 150"*), áudio, print da galeria.
  - Perfil incompleto: aviso "complete seu perfil para calcular o gasto" com atalho para
    `/perfil/dados`; botão de registrar desabilitado.
  - Rótulos internos "comeu / gastou / saldo"; o "saldo do dia" da tela inicial não muda.
- **Confirmação** (antes de gravar; pulada no modo preguiçoso quando toda atividade tem duração): lista do que a IA entendeu com campos editáveis
  e kcal prévias; adicionar/remover atividade; confirmar.
- **Detalhe** `/atividades/:id` (sem tab bar, padrão de `DetalheItemPage`): nome, data/hora,
  via (texto/áudio/print), kcal grandes + linha "pela frequência cardíaca média (Keytel
  2005)" / "pela tabela de esforço (Compendium 2024)" / "pelo seu aparelho", dados editáveis,
  "o que você mandou" (print, texto ou transcrição), apagar com confirmação.
- Animações com Motion respeitando `useReducedMotion`; sem CSS puro; MUI + `paleta(theme)`.

## Testes

- `domain/gasto.test.ts`: TMB/base; cada método (aparelho ativas/total, Keytel H/M, MET por
  esforço e default); clamp em 0; escolha de método (FC em musculação cai em MET);
  saldo do dia; arredondamento.
- `ai/parseAtividade.test.ts`: JSON válido, múltiplas atividades, campos fora de faixa →
  null, slug desconhecido → `exercicio_generico`, lixo → `IA_RESPOSTA_INVALIDA`.
- Sem teste com rede.

## Futuro (registrado, não construir agora)

Pedido do usuário: deixar no plano e implementar de um jeito que facilite.
- **Atividades no feed social** (curtir/comentar treino, ranking). O modelo já permite: cada
  atividade é uma linha com id, `user_id` e `realizada_em` — o feed vira uma consulta.
- **Integrações** (Strava, Garmin, Apple Saúde, Google Fit). O modelo já permite: linha com
  `origem='<serviço>'` e `entrada_id` nulo; um id externo para deduplicar entra na migration da
  integração.
- Passos do dia, gráfico semanal/mensal de déficit, meta de peso, editar pesagens antigas.

## Entrega

Branch `feat/saldo-atividades`, PR. `code-reviewer` após edições; `security-reviewer` antes
do merge (há upload). Commit a cada etapa concluída.

## Decisões que tomei (conferir)

- **Base do dia usa o peso daquele dia** (histórico de peso); altura e idade são as atuais.
  A semente do histórico usa o peso atual com data de criação da conta — para dias antes da
  primeira mudança registrada, a base usa esse peso.
- **Atividades guardam `perfil_usado` mesmo com o histórico**: o registro fica imutável e não
  depende de uma consulta ao histórico para ser exibido ou editado.
- **Sem perfil completo não dá para registrar** (botão desabilitado + `PERFIL_INCOMPLETO`).
  Antes eu tinha sugerido "registra e calcula depois"; isso exigiria kcal pendente e recálculo
  posterior, complexidade sem ganho real — trocar pelo bloqueio é mais simples e honesto.
- **Kcal do aparelho "total" tem o repouso descontado**; "ativas" entram direto.
- **Fórmula MET:** gasto absoluto do Compendium (`MET × 3,5 × peso/200`) menos o repouso real
  da pessoa. (Na conversa descrevi como "MET sobre a sua TMB"; a forma correta é esta.)
- **Cor do saldo:** verde (status "meta") quando o saldo vai na direção do objetivo do perfil
  (déficit para perder peso, superávit para ganhar massa, |saldo| ≤ 150 para manter); senão,
  cor de texto normal. Nunca vermelho — o módulo informa, não julga.
- Retenção do print igual à das mídias de comida (`RETENCAO_MIDIA_DIAS`).
- **Prévia de kcal na confirmação** via `POST /api/atividades/previa` (conta só no servidor,
  nada duplicado no frontend).
- **`kcal_aparelho_ativas` guardado** na tabela e editável no PATCH, para o recálculo saber se
  desconta o repouso.

## Fica para quem implementa

Nomes internos de componentes, divisão de PRs/commits, valores exatos de MET por tipo (da
checagem), ícone exato de cada tipo de atividade, texto das mensagens de erro.
