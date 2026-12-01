# Várias refeições numa entrada — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** uma entrada de comida (texto, áudio ou foto) que cita várias refeições vira um registro por refeição, cada uma no horário dela (regra B).

**Architecture:**
- A IA recebe os nomes das refeições da pessoa e devolve grupos `{refeicao, alimentos}`.
- Uma função pura de domínio casa os nomes com as refeições da pessoa e junta os grupos repetidos.
- Outra função pura aplica a regra B do horário.
- O confirmar grava o lote numa transação, e o frontend mostra um bloco por refeição.

**Tech Stack:** TypeScript, Express 5, pg, Zod 4, Vitest, React 19, MUI 9, Motion.

**Spec:** `docs/superpowers/specs/2026-12-01-varias-refeicoes-design.md`

## Global Constraints

- Seguir o `CLAUDE.md` da raiz:
  - domínio em português;
  - Zod em toda entrada de rota;
  - `AppError` para erros de domínio;
  - SQL puro em `backend/src/repos`;
  - IA isolada em `backend/src/ai/` atrás de `ProvedorIA`;
  - cores só do tema, via `paleta(theme)`;
  - animação com Motion respeitando `useReducedMotion`;
  - sem CSS puro.
- Todo módulo com entrada por IA usa `gravarSePreguicoso` (backend) e `useFluxoIA` (frontend).
- `docs/api-contract.md` é a fonte da verdade e muda no mesmo commit que a rota.
- Sem refeição citada, o comportamento é exatamente o de hoje: um grupo, refeição pelo horário, hora do envio.
- Nome de refeição desconhecido nunca gera erro: vale como "não citado".
- Limite de 40 alimentos para a entrada inteira.
- As regras de mídia do PR #9 continuam valendo para o lote:
  - formato `/uploads/`;
  - o arquivo existe;
  - a URL não é usada por linha de outra pessoa;
  - retry do dono é idempotente.
- Commits: mensagem em português sem acentos, no estilo "Comida: …", terminando com:
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` e
  `Claude-Session: https://claude.ai/code/session_011EQpY73KAYSukvF5HtaEdt`. Sem push.

## Review Focus

1. **IA devolve o formato antigo** `{"alimentos":[...]}`: vira um grupo sem refeição, com o comportamento de hoje. Teste na Task 2.
2. **Nome com outra caixa ou sem acento** ("almoco", "CAFÉ DA MANHÃ"): casa com a refeição certa. Teste na Task 1.
3. **Nome fora da lista** ("brunch"): cai na refeição do horário, sem erro. Teste na Task 1.
4. **Ceia que cruza a meia-noite** (22:01–04:59):
   - citada à 01:00, é a refeição do horário e fica com a hora do envio;
   - citada às 20:00, o início ainda não chegou e fica com a hora do envio.
   Teste na Task 1.
5. **Retry do confirmar em lote com o mesmo áudio:** devolve todos os registros com 200, sem duplicar. Apagar um dos registros não apaga o áudio enquanto o outro existir. Verificação manual via curl na Task 3; o projeto não tem teste de rota.

---

### Task 1: Domínio — montar grupos e regra B

**Files:**
- Create: `backend/src/domain/gruposRefeicao.ts`
- Test: `backend/src/domain/gruposRefeicao.test.ts`

**Interfaces:**
- Consumes:
  - `Refeicao` e `Alimento` de `domain/tipos.ts`;
  - `detectarRefeicao(instante, timezone, refeicoes)` de `domain/refeicao.ts`;
  - `dataLocal`, `parseData` e `localParaUtc` de `domain/tempo.ts`;
  - `paraMinutos` de `domain/refeicao.ts`.
- Produces:
  - `export interface GrupoLido { refeicao: string | null; alimentos: Alimento[] }`, o formato que a IA devolve, já parseado.
  - `export interface GrupoMontado { refeicao: Refeicao; alimentos: Alimento[] }`.
  - `export function montarGrupos(lidos: GrupoLido[], refeicoes: Refeicao[], base: Date, timezone: string): GrupoMontado[]`
  - `export function horarioDaRefeicao(refeicao: Refeicao, base: Date, agora: Date, timezone: string, refeicoes: Refeicao[]): Date`

Regras de `montarGrupos`:
- O nome é casado sem acento, sem diferença de caixa e com `trim`.
- `null` e nome desconhecido viram `detectarRefeicao(base, timezone, refeicoes)`.
- Grupos que terminam na mesma refeição se juntam, na ordem da primeira aparição.
- Grupo sem alimento é descartado.
- No total, ficam no máximo 40 alimentos; os excedentes são cortados no fim.

Regras de `horarioDaRefeicao`:
- Se `refeicao.id === detectarRefeicao(base, …).id`, devolve `base`.
- Senão, calcula `inicio` = o horário `refeicao.inicio` no dia local de `base`. Devolve `inicio` se `inicio <= agora`; senão, devolve `base`.

- [ ] **Step 1: Write the failing tests** (`gruposRefeicao.test.ts`)

  Fixtures:
  - refeições do perfil padrão, com ids fixos: Café da manhã 05:00–10:00, Almoço 10:01–15:00, Lanche 15:01–18:00, Janta 18:01–22:00, Ceia 22:01–04:59;
  - `timezone = 'America/Sao_Paulo'`;
  - `ovos` e `arroz` como `Alimento`.

  Casos de `montarGrupos`:
  - `[{refeicao:'Café da manhã',alimentos:[ovos]},{refeicao:'Almoço',alimentos:[arroz]}]` às 20:00 → 2 grupos, nas refeições café e almoço, nessa ordem.
  - `refeicao:'almoco'` e `'CAFÉ DA MANHÃ'` → casam com Almoço e com Café da manhã.
  - `refeicao:'brunch'` às 12:30 → Almoço.
  - `[{refeicao:null,…},{refeicao:'Almoço',…}]` às 12:30 → 1 grupo (Almoço) com os alimentos dos dois.
  - Grupo com `alimentos: []` → some do resultado.
  - 2 grupos com 30 alimentos cada → 40 alimentos no total.

  Casos de `horarioDaRefeicao` (base = agora, salvo indicação):
  - Café citado às 20:00 do dia 2026-12-01 → 2026-12-01 05:00 local.
  - Almoço citado às 12:30 → a própria base (12:30).
  - Janta citada às 09:00 → base, porque o início ainda não chegou.
  - Ceia citada às 01:00 → base, porque é a refeição do horário.
  - Ceia citada às 20:00 → base (22:01 > agora).
  - Retroativo: base = 2026-11-28 12:00 local, agora = 2026-12-01 20:00, janta → 2026-11-28 18:01 local.

- [ ] **Step 2: Run** `npm test -- gruposRefeicao` em `backend/`. Expected: FAIL (módulo inexistente).
- [ ] **Step 3: Implement** `gruposRefeicao.ts` com as duas funções e os dois tipos acima. A normalização do nome usa `normalize('NFD')` e remove os diacríticos.
- [ ] **Step 4: Run** `npm test -- gruposRefeicao`. Expected: PASS.
- [ ] **Step 5: Commit** com a mensagem "Comida: dominio de varias refeicoes (grupos e horario)".

### Task 2: IA — prompt e parser em grupos

**Files:**
- Modify: `backend/src/ai/prompt.ts`, `backend/src/ai/parse.ts`, `backend/src/ai/tipos.ts`, `backend/src/ai/openai.ts`, `backend/src/ai/gemini.ts`
- Test: `backend/src/ai/parse.test.ts`

**Interfaces:**
- Consumes: `GrupoLido` (Task 1).
- Produces:
  - `export function parsearGrupos(bruto: string): GrupoLido[]` em `parse.ts`. Aceita `{"refeicoes":[{"refeicao":string|null,"alimentos":[...]}]}` e também o formato antigo `{"alimentos":[...]}`, que vira `[{refeicao:null, alimentos}]`. Os alimentos passam pelo mesmo arredondamento de `parsearAlimentos`. Resposta sem nenhum alimento gera o mesmo `AppError('IA_RESPOSTA_INVALIDA', …)` de hoje.
  - `export function pedeRefeicoes(nomes: string[]): string` em `prompt.ts`: acréscimo à instrução com a lista de nomes e a regra.
  - Em `ProvedorIA`:
    - `interpretarTexto(texto: string, refeicoes: string[]): Promise<GrupoLido[]>`
    - `interpretarImagem(base64, mimetype, refeicoes: string[]): Promise<{ descricao: string; grupos: GrupoLido[] }>`
    - `interpretarAudio(caminho, mimetype, refeicoes: string[]): Promise<{ transcricao: string; grupos: GrupoLido[] }>`
    - Os `ResultadoVisao`/`ResultadoAudio` da comida mudam de acordo.

Conteúdo do prompt:
- `INSTRUCAO` passa a mostrar o formato `{"refeicoes":[{"refeicao":null,"alimentos":[…]}]}`.
- `pedeRefeicoes` diz que:
  - `refeicao` deve ser exatamente um dos nomes listados;
  - só se separa em grupos quando a pessoa cita refeições ou momentos diferentes;
  - sem citação, devolve um grupo só, com `refeicao: null`;
  - nunca inventa refeição.
- A proteção contra injeção que já existe continua.

- [ ] **Step 1: Write failing tests** em `parse.test.ts`:
  - formato novo com 2 grupos → 2 `GrupoLido`;
  - formato antigo `{"alimentos":[…]}` → 1 grupo, `refeicao: null`;
  - `refeicao` que não é string → `null`;
  - nenhum alimento em nenhum grupo → lança `IA_RESPOSTA_INVALIDA`;
  - JSON embrulhado em ```json → aceito.
- [ ] **Step 2: Run** `npm test -- parse`. Expected: FAIL.
- [ ] **Step 3: Implement** `parsearGrupos`, `pedeRefeicoes`, as assinaturas novas de `ProvedorIA` e os dois provedores:
  - passar `INSTRUCAO + pedeRefeicoes(refeicoes)`, mais `PEDE_DESCRICAO`/`PEDE_TRANSCRICAO` onde já se usam;
  - o contador de itens de `pedirJson` passa a ser o total de alimentos.
  - `parsearAlimentos` só sai se ficar sem uso.
- [ ] **Step 4: Run** `npm test` e `npm run typecheck` em `backend/`. O typecheck vai falhar em `routes/registros.ts`, que é da Task 3. Rode as Tasks 2 e 3 em sequência e só faça o commit da Task 2 depois que o typecheck passar, ou junte as duas num commit.
- [ ] **Step 5: Commit** com a mensagem "Comida: IA devolve alimentos agrupados por refeicao".

### Task 3: Rotas, repo e contrato

**Files:**
- Modify: `backend/src/repos/registros.ts`, `backend/src/routes/registros.ts`, `backend/src/domain/tipos.ts`, `docs/api-contract.md`

**Interfaces:**
- Consumes: `montarGrupos` e `horarioDaRefeicao` (Task 1); as assinaturas novas de `ia.*` (Task 2).
- Produces:
  - Em `domain/tipos.ts`:
    - `export interface GrupoInterpretado { refeicao_sugerida: Refeicao; alimentos: Alimento[]; totais: Totais }`
    - `Interpretacao` passa a ser `{ tipo_entrada; descricao_bruta; midia_url; grupos: GrupoInterpretado[]; registros?: Registro[] }`.
  - Repo:
    - `criarRegistros(base: { userId; tipo_entrada; descricao_bruta; midia_url }, itens: { refeicao_id: string; alimentos: Alimento[]; criado_em: Date }[]): Promise<Registro[]>`: INSERT de todos numa `transacao`; devolve na ordem dos itens.
    - `buscarRegistrosPorMidia(userId, url): Promise<Registro[]>`: substitui `buscarRegistroPorMidia`.
  - `POST /api/registros/confirmar`:
    - body `{ tipo_entrada, descricao_bruta, midia_url?, criado_em?, grupos: [{ refeicao_id: uuid, alimentos: alimento[] (1..40) }] (1..10) }`, com no máximo 40 alimentos somando todos os grupos;
    - resposta `201 { registros: Registro[] }`, e o retry do dono responde `200 { registros }`;
    - cada `refeicao_id` precisa ser da pessoa, senão 404 como hoje;
    - o horário de cada grupo é `horarioDaRefeicao(refeicao, base = criado_em ?? agora, agora, perfil.timezone, refeicoes)`.

Rotas `/texto`, `/foto` e `/audio`:
- passam os nomes das refeições da pessoa à IA;
- `montarInterpretacao` usa `montarGrupos` com base = `lerCriadoEm(...)`;
- o modo preguiçoso grava todos os grupos com `gravarSePreguicoso(perfil, total > 0, () => criarRegistros(...))`, com o horário de cada um pela regra B, e devolve `registros`;
- nenhum alimento continua significando "não grava".

Contrato: documente a interpretação nova, o confirmar em lote, a regra B e o retry, nas seções de registros.

Note: `porId` hoje usa o pool. Dentro da transação, leia os registros depois do COMMIT ou com o client da transação, o que ficar mais simples.

- [ ] **Step 1: Implement** os tipos, o repo, as rotas e o contrato.
- [ ] **Step 2: Run** `npm run typecheck`, `npm test` e `npm run build` em `backend/`. Expected: tudo ok.
- [ ] **Step 3: Verificação manual** via curl contra o servidor de dev (`npm run dev`), com uma conta local de teste:
  - `/texto` com "café da manhã 2 ovos, almoço arroz e feijão" → 2 grupos (Café, Almoço);
  - `/texto` com "arroz e feijão" → 1 grupo, refeição do horário;
  - confirmar lote → 201 com 2 registros, horários pela regra B;
  - repetir o confirmar com uma `midia_url` de teste → 200 com os mesmos 2 registros;
  - apagar um dos dois → o arquivo continua; apagar o outro → o arquivo sai do disco.

  Registre a saída no relatório. Ao final, apague a conta de teste e o arquivo.
- [ ] **Step 4: Commit** com a mensagem "Comida: confirmar em lote e interpretacao em grupos".

### Task 4: Frontend — tipos, fluxo e confirmação em blocos

**Files:**
- Modify:
  - `frontend/src/lib/types.ts`, `frontend/src/lib/api.ts`;
  - `frontend/src/captura/salva.ts` (+ `salva.test.ts`);
  - `frontend/src/captura/useEntradaIA.ts`;
  - `frontend/src/components/ConfirmacaoRegistro.tsx`.
- Create: `frontend/src/components/confirmacao/grupos.ts` + `grupos.test.ts`. Pode criar `BlocoRefeicao.tsx` na mesma pasta se `ConfirmacaoRegistro.tsx` passar de ~250 linhas.

**Interfaces:**
- Consumes: o contrato da Task 3.
- Produces:
  - Em `types.ts`:
    - `GrupoInterpretado`;
    - `Interpretacao` com `grupos` e `registros?`;
    - `EntradaConfirmacao = { tipo_entrada; descricao_bruta; midia_url; criado_em?; grupos: { refeicao_id: string; alimentos: Alimento[] }[] }`.
  - `api.confirmar(entrada): Promise<{ registros: Registro[] }>`.
  - Em `grupos.ts` (funções puras do estado da tela, todas devolvendo estado novo):
    - `export interface BlocoEdicao { chave: string; refeicao_id: string; alimentos: Alimento[] }`
    - `blocosDe(i: Interpretacao): BlocoEdicao[]`
    - `trocarRefeicao(blocos, chave, refeicaoId)`: se outro bloco já está nessa refeição, junta os dois.
    - `removerAlimento(blocos, chave, indice)`: o bloco que fica vazio sai.
    - `editarAlimento(blocos, chave, indice, alimento)`
    - `adicionarAlimento(blocos, chave, alimento)`
    - `paraConfirmacao(blocos)`: só blocos com alimentos.

Tela:
- um bloco por grupo: chips de refeição, lista de alimentos editável como hoje e total do bloco;
- total geral embaixo;
- um botão "confirmar" para todos, desabilitado sem nenhum alimento;
- com um grupo só, o visual é o de hoje.

`useEntradaIA`:
- "foi gravado" = `registros` com pelo menos 1 item;
- "salvar refeição", quando marcado, salva cada registro do lote;
- o aviso de gravação no modo preguiçoso cita as refeições gravadas.

`salva.ts`: a confirmação vinda das refeições salvas vira um grupo só.

- [ ] **Step 1: Write failing tests** em `grupos.test.ts`:
  - `blocosDe` com 2 grupos → 2 blocos;
  - `trocarRefeicao` para a refeição de outro bloco → os blocos se juntam;
  - `removerAlimento` do único item → o bloco some;
  - `paraConfirmacao` ignora bloco vazio.

  Ajuste `salva.test.ts` para o formato `grupos`.
- [ ] **Step 2: Run** `npm test -- grupos salva` em `frontend/`. Expected: FAIL.
- [ ] **Step 3: Implement** os tipos, a api, `grupos.ts`, `salva.ts`, `useEntradaIA.ts` e a tela.
- [ ] **Step 4: Run** `npm run typecheck`, `npm test` e `npm run build` em `frontend/`. Expected: tudo ok.
- [ ] **Step 5: Commit** com a mensagem "Comida: confirmacao com um bloco por refeicao".
