# Saldo (atividades + déficit real) — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Aba "saldo" que registra atividades físicas por texto/áudio/print (IA só extrai, app calcula kcal por fórmula), mostra comeu × gastou × saldo do dia, e um histórico de peso com gráfico no perfil.

**Architecture:** Módulo isolado em arquivos próprios em cada camada (rotas, repos, domínio, IA, telas). Dependência num sentido só: saldo lê dieta (kcal comidas, perfil, peso), dieta nunca importa saldo. Duas peças viram compartilhadas por decisão do usuário: o modo preguiçoso (`gravarSePreguicoso` + `useFluxoIA`) e a TMB (`tmbMifflin`).

**Tech Stack:** TypeScript · Express 5 + `pg` + Zod 4 · Vitest · React 19 + MUI 9 + Motion · recharts 3 (novo) · OpenAI/Gemini via `ProvedorIA`.

**Spec:** `docs/superpowers/specs/2026-11-30-saldo-atividades-design.md` — leia junto; o plano argumenta a partir dele.

## Global Constraints

- Branch `feat/saldo-atividades`; PR no fim. Commit a cada task concluída; **push só no fim, pelo orquestrador**.
- Domínio em português, termos técnicos em inglês; colunas e campos de API em snake_case.
- SQL puro em repos, sem ORM. Migrations novas `009_historico_peso.sql` e `010_atividades.sql`; nunca editar 001–008.
- Toda entrada de rota validada com Zod antes do banco. Erros via `AppError(codigo, mensagem)`.
- IA só em `backend/src/ai/`, atrás de `ProvedorIA`. A IA **extrai**; nunca calcula kcal.
- Sem teste que dependa de rede. Testes focados em cálculo e parsing.
- Frontend só MUI (`sx`/`styled`) + `paleta(theme)`; nenhum hex fora de `theme/tema.ts`; Motion com `useReducedMotion`; sem CSS puro.
- `docs/api-contract.md` é a fonte da verdade: cada endpoint novo entra nele na mesma task que o cria.
- Arredondar kcal/peso a 1 casa com `arredondar` de `domain/nutricao.ts`.
- Base do dia = `TMB × 1,2`. Nunca vermelho no saldo.
- Nada da dieta muda de comportamento: meta, "saldo do dia" da tela inicial, resumos, calendário, relatório, social.

## Review Focus

1. **Modo preguiçoso com atividade sem duração** — não pode gravar direto; abre a confirmação com o campo destacado. Teste em Task 6 (`gravarSePreguicoso` com `completa=false`) e Task 8 (`atividadesCompletas`).
2. **Pesagem perto da meia-noite** — uma pesagem às 23:50 no fuso do perfil vale para aquele dia, não para o seguinte em UTC. Teste em Task 2 (`pesoDoDia` na borda do dia).
3. **Perfil sem idade/sexo/altura** — saldo devolve `perfil_completo:false` com base/saldo `null`, e registrar dá `400 PERFIL_INCOMPLETO`, nunca um número inventado. Teste em Task 3 (`perfilUsadoDe` → `null`).
4. **Editar a duração de uma atividade com kcal do aparelho** — o valor continua vindo do aparelho (só o desconto de repouso muda), não troca de método. Teste em Task 3.
5. **Peso digitado com vírgula ("82,4")** — aceita como 82,4; lixo ("abc", "0") é recusado no cliente. Teste em Task 13 (`lerPeso`).

---

### Task 1: Validar a base do cálculo e fixar os valores de MET

Pesquisa, sem código. Pedido explícito do usuário: "procurar uma base bem estruturada e validada… se esse que você viu valida, vamos utilizar".

**Files:**
- Modify: `docs/superpowers/specs/2026-11-30-saldo-atividades-design.md` (seção "Validação da base")
- Create: `docs/referencias-gasto.md`

**Interfaces:**
- Produces: tabela em `docs/referencias-gasto.md` com, para cada slug do catálogo (lista no spec, seção "Catálogo"), `nome`, `categoria` (`cardio_continuo` | `intermitente` | `forca`), `met.leve`, `met.moderado`, `met.vigoroso` e o código do Compendium 2024 de cada valor. Task 3 copia esta tabela.

- [ ] **Step 1:** Confirmar no artigo original os coeficientes de Keytel 2005 (doi 10.1080/02640410470001730089) — os do spec, seção "Kcal de uma atividade", item 2. Anotar a fonte exata.
- [ ] **Step 2:** Confirmar que "MET × 3,5 × peso/200 − repouso real" é prática aceita (página "Corrected METs" do pacompendium.com e literatura citada lá).
- [ ] **Step 3:** Ver como 2–3 apps conhecidos (Apple Saúde, Garmin, Strava) separam kcal ativas × totais; confirmar a regra "total → desconta repouso".
- [ ] **Step 4:** Preencher a tabela de MET a partir do Compendium 2024 (pacompendium.com) para os ~25 slugs, incluindo `exercicio_generico` (leve 3,5 · moderado 5,0 · vigoroso 8,0 se o Compendium não tiver equivalente — registrar como escolha nossa).
- [ ] **Step 5:** Se algo divergir do spec, atualizar o spec com o motivo. Se tudo confirmar, escrever "confirmado em <data>, fontes: …" na seção "Validação da base".
- [ ] **Step 6: Commit** — `git add docs/ && git commit -m "Saldo: valida base do cálculo de gasto e fixa METs"`

---

### Task 2: Histórico de peso (banco, repo, regras, rotas)

**Files:**
- Create: `backend/src/db/migrations/009_historico_peso.sql`
- Create: `backend/src/repos/peso.ts`
- Create: `backend/src/domain/peso.ts`, `backend/src/domain/peso.test.ts`
- Modify: `backend/src/routes/me.ts` (PUT `/` e rotas novas `/peso`)
- Modify: `docs/api-contract.md` (seção nova "Peso")

**Interfaces:**
- Produces:
  - `domain/peso.ts`: `interface Pesagem { peso_kg: number; registrado_em: Date }` · `pesoDoDia(pesagens: Pesagem[], fimDoDia: Date, pesoAtual: number | null): number | null` — último ponto com `registrado_em < fimDoDia`; se nenhum, o primeiro ponto; sem pontos, `pesoAtual`. `pesagens` em qualquer ordem.
  - `repos/peso.ts`: `listarPesagens(userId: string): Promise<Pesagem[]>` (ordem cronológica) · `registrarPesagem(userId: string, pesoKg: number): Promise<LinhaUsuario>` — **um único statement** (CTE: `INSERT INTO historico_peso … RETURNING` + `UPDATE users SET peso_kg … RETURNING <COLUNAS>`), sempre grava ponto.
  - API: `GET /api/me/peso` → `200 { pontos: Array<{ peso_kg: number; registrado_em: string }> }` · `POST /api/me/peso` `{ peso_kg: number }` (20–400) → `201 Perfil`.

- [ ] **Step 1: Migration** — tabela e índice exatamente como no spec ("Histórico de peso"), mais a semente `INSERT … SELECT id, peso_kg, created_at FROM users WHERE peso_kg IS NOT NULL`.
- [ ] **Step 2: Escrever os testes de `pesoDoDia`**

```ts
const p = (peso_kg: number, iso: string) => ({ peso_kg, registrado_em: new Date(iso) });
const pontos = [p(84, '2026-10-01T12:00:00Z'), p(82.4, '2026-11-20T02:50:00Z')];
// 2026-11-19 23:50 em America/Sao_Paulo = 2026-11-20T02:50Z; fim do dia 19 local = 2026-11-20T03:00Z
it('pesagem às 23:50 local vale para aquele dia', () => {
  expect(pesoDoDia(pontos, new Date('2026-11-20T03:00:00Z'), 80)).toBe(82.4);
});
it('dia anterior à pesagem usa o ponto anterior', () => {
  expect(pesoDoDia(pontos, new Date('2026-11-19T03:00:00Z'), 80)).toBe(84);
});
it('dia antes do primeiro ponto usa o primeiro ponto', () => {
  expect(pesoDoDia(pontos, new Date('2026-09-01T03:00:00Z'), 80)).toBe(84);
});
it('sem pontos usa o peso atual', () => {
  expect(pesoDoDia([], new Date('2026-11-20T03:00:00Z'), 80)).toBe(80);
  expect(pesoDoDia([], new Date('2026-11-20T03:00:00Z'), null)).toBeNull();
});
it('ignora a ordem de entrada', () => {
  expect(pesoDoDia([...pontos].reverse(), new Date('2026-11-20T03:00:00Z'), 80)).toBe(82.4);
});
```

- [ ] **Step 3:** `cd backend && npx vitest run src/domain/peso.test.ts` → FAIL (módulo não existe).
- [ ] **Step 4:** Implementar `pesoDoDia` e `repos/peso.ts`.
- [ ] **Step 5:** Rodar o teste → PASS.
- [ ] **Step 6: Rotas em `me.ts`.** Extrair a lógica de metas do `PUT /` para `function aplicarMetas(atual: Perfil, campos: CamposAtualizaveis): void` (mesmo comportamento, sem mudar o `PUT`). No `PUT /`: se `campos.peso_kg` é número e difere de `atual.peso_kg`, chamar `registrarPesagem` antes de `atualizarUsuario` e remover `peso_kg` de `campos` (o resto segue igual). `GET /peso` e `POST /peso` novos; o `POST` chama `registrarPesagem` e, se `metas_automaticas`, `aplicarMetas` + `atualizarUsuario` só com as metas.
- [ ] **Step 7: Verificar** — `npm run typecheck && npm test` (tudo verde); com o banco de dev: `npm run migrate` aplica 009 sem erro; `PUT /api/me {peso_kg: 81}` cria 1 ponto, repetir com 81 não cria; `POST /api/me/peso {peso_kg: 81}` cria ponto sempre.
- [ ] **Step 8:** Atualizar `docs/api-contract.md` (tipos e as duas rotas; nota no `PUT /api/me` de que peso alterado grava ponto).
- [ ] **Step 9: Commit** — `git commit -m "Histórico de peso: tabela, regra do peso do dia e rotas /me/peso"`

---

### Task 3: Cálculo de gasto (domínio puro) e catálogo

**Files:**
- Modify: `backend/src/domain/nutricao.ts` (extrair `tmbMifflin`, usar em `calcularMetas`)
- Create: `backend/src/domain/catalogoAtividades.ts`
- Create: `backend/src/domain/gasto.ts`, `backend/src/domain/gasto.test.ts`

**Interfaces:**
- Consumes: tabela de METs de Task 1; `arredondar` de `nutricao.ts`.
- Produces:
  - `nutricao.ts`: `tmbMifflin(d: { sexo: Sexo | null; idade: number | null; peso_kg: number | null; altura_cm: number | null }): number | null`.
  - `catalogoAtividades.ts`: `SLUGS_ATIVIDADE` (as const) · `type SlugAtividade` · `type Categoria = 'cardio_continuo' | 'intermitente' | 'forca'` · `CATALOGO: Record<SlugAtividade, { nome: string; categoria: Categoria; met: { leve: number; moderado: number; vigoroso: number } }>` (código do Compendium em comentário por linha) · `slugOuGenerico(s: string): SlugAtividade`.
  - `gasto.ts`:
    - `type MetodoCalculo = 'aparelho' | 'frequencia_cardiaca' | 'met'`
    - `interface PerfilUsado { peso_kg: number; idade: number; sexo: Sexo; altura_cm: number; tmb: number }`
    - `interface DadosAtividade { tipo: SlugAtividade; duracao_min: number; esforco: number | null; fc_media: number | null; kcal_aparelho: number | null; kcal_aparelho_ativas: boolean | null }`
    - `perfilUsadoDe(p: { sexo; idade; altura_cm }, pesoKg: number | null): PerfilUsado | null`
    - `intensidade(esforco: number | null): 'leve' | 'moderado' | 'vigoroso'` (0–3, 4–6, 7–10; null → moderado)
    - `calcularKcal(a: DadosAtividade, corpo: PerfilUsado): { kcal: number; metodo_calculo: MetodoCalculo }` — ordem aparelho → FC (só `cardio_continuo`) → MET; sempre `max(…, 0)` e arredondado.
    - `baseDoDia(tmb: number): number` (= `tmb × 1,2`, arredondado)
    - `montarSaldo(comeu: number, baseKcal: number | null, kcalAtividades: number[]): { gasto_atividades: number; gasto_total: number | null; saldo: number | null }`

- [ ] **Step 1: Escrever os testes** (corpo de referência: homem, 30 anos, 80 kg, 180 cm → TMB 1780; mulher, 28 anos, 62 kg, 165 cm → TMB 1350,25)

```ts
const H = { peso_kg: 80, idade: 30, sexo: 'M', altura_cm: 180, tmb: 1780 } as const;
const F = { peso_kg: 62, idade: 28, sexo: 'F', altura_cm: 165, tmb: 1350.25 } as const;
const ativ = (p: Partial<DadosAtividade>): DadosAtividade => ({ tipo: 'corrida', duracao_min: 30, esforco: null, fc_media: null, kcal_aparelho: null, kcal_aparelho_ativas: null, ...p });

it('tmbMifflin igual à de calcularMetas', () => { expect(tmbMifflin({ sexo: 'M', idade: 30, peso_kg: 80, altura_cm: 180 })).toBe(1780); });
it('base = TMB × 1,2', () => { expect(baseDoDia(1780)).toBe(2136); expect(baseDoDia(1350.25)).toBe(1620.3); });
it('perfil incompleto → null', () => {
  expect(perfilUsadoDe({ sexo: 'M', idade: null, altura_cm: 180 }, 80)).toBeNull();
  expect(perfilUsadoDe({ sexo: 'M', idade: 30, altura_cm: 180 }, null)).toBeNull();
});
it('aparelho com kcal ativas entra direto', () => {
  expect(calcularKcal(ativ({ kcal_aparelho: 500, kcal_aparelho_ativas: true }), H)).toEqual({ kcal: 500, metodo_calculo: 'aparelho' });
});
it('aparelho total desconta o repouso do período', () => {
  expect(calcularKcal(ativ({ kcal_aparelho: 500, kcal_aparelho_ativas: false }), H)).toEqual({ kcal: 462.9, metodo_calculo: 'aparelho' });
});
it('editar a duração de atividade do aparelho continua no aparelho', () => {
  expect(calcularKcal(ativ({ duracao_min: 45, kcal_aparelho: 500, kcal_aparelho_ativas: null, fc_media: 150 }), H)).toEqual({ kcal: 444.4, metodo_calculo: 'aparelho' });
});
it('Keytel homem, FC 150, 30 min', () => {
  expect(calcularKcal(ativ({ fc_media: 150 }), H)).toEqual({ kcal: 403.8, metodo_calculo: 'frequencia_cardiaca' });
});
it('Keytel mulher, FC 150, 30 min', () => {
  expect(calcularKcal(ativ({ fc_media: 150 }), F)).toEqual({ kcal: 265.3, metodo_calculo: 'frequencia_cardiaca' });
});
it('FC em musculação cai em MET', () => {
  expect(calcularKcal(ativ({ tipo: 'musculacao', fc_media: 150 }), H).metodo_calculo).toBe('met');
});
it('MET: (MET × 3,5 × peso/200 − TMB/1440) × min', () => {
  // usar o MET moderado da corrida do catálogo; com MET 8 e 60 min o valor é 597.8
  const met = CATALOGO.corrida.met.moderado;
  expect(calcularKcal(ativ({ duracao_min: 60 }), H).kcal).toBe(arredondar((met * 3.5 * 80 / 200 - 1780 / 1440) * 60));
});
it('intensidade pelo esforço', () => {
  expect([0, 3, 4, 6, 7, 10, null].map(intensidade)).toEqual(['leve', 'leve', 'moderado', 'moderado', 'vigoroso', 'vigoroso', 'moderado']);
});
it('nunca negativo', () => {
  expect(calcularKcal(ativ({ kcal_aparelho: 20, kcal_aparelho_ativas: false }), H).kcal).toBe(0);
});
it('saldo do dia', () => {
  expect(montarSaldo(1850, 2050, [380, 340])).toEqual({ gasto_atividades: 720, gasto_total: 2770, saldo: -920 });
  expect(montarSaldo(1850, null, [380])).toEqual({ gasto_atividades: 380, gasto_total: null, saldo: null });
});
it('slug desconhecido vira genérico', () => { expect(slugOuGenerico('quidditch')).toBe('exercicio_generico'); });
```

- [ ] **Step 2:** `cd backend && npx vitest run src/domain/gasto.test.ts` → FAIL.
- [ ] **Step 3:** Implementar `tmbMifflin` (e `calcularMetas` passa a usá-la), o catálogo (valores da Task 1) e `gasto.ts`. Keytel com os coeficientes confirmados na Task 1; repouso por minuto = `tmb / 1440`.
- [ ] **Step 4:** `npm test` → PASS, incluindo os testes antigos de `nutricao.test.ts` (prova de que a dieta não mudou).
- [ ] **Step 5: Commit** — `git commit -m "Saldo: cálculo de gasto por aparelho, FC (Keytel) e MET, e catálogo"`

---

### Task 4: Prompt e parsing de atividades (IA, puro)

**Files:**
- Create: `backend/src/ai/promptAtividade.ts`
- Create: `backend/src/ai/parseAtividade.ts`, `backend/src/ai/parseAtividade.test.ts`

**Interfaces:**
- Consumes: `extrairJson` de `ai/parse.ts`; `SLUGS_ATIVIDADE`, `slugOuGenerico` (Task 3).
- Produces:
  - `promptAtividade.ts`: `INSTRUCAO_ATIVIDADE: string` (formato JSON `{"atividades":[{"tipo","nome","duracao_min","esforco","fc_media","distancia_km","kcal_aparelho","kcal_aparelho_ativas"}]}`, lista de slugs válidos, "não calcule calorias, só copie kcal se aparecerem no print", mesma blindagem `<entrada_usuario>` do prompt de comida) · `PEDE_DESCRICAO_ATIVIDADE` · `PEDE_TRANSCRICAO_ATIVIDADE`.
  - `parseAtividade.ts`: `interface AtividadeLida { tipo: SlugAtividade; nome: string; duracao_min: number | null; esforco: number | null; fc_media: number | null; distancia_km: number | null; kcal_aparelho: number | null; kcal_aparelho_ativas: boolean | null }` · `parsearAtividades(bruto: string): AtividadeLida[]` · `parsearAtividadesVisao(bruto: string): { atividades: AtividadeLida[]; descricao: string }` · `parsearAtividadesAudio(bruto: string): { transcricao: string; atividades: AtividadeLida[] }` · `atividadeEntradaSchema` (Zod, para validar o que vem do cliente).

- [ ] **Step 1: Testes**

```ts
it('lê várias atividades', () => {
  const r = parsearAtividades('{"atividades":[{"tipo":"musculacao","nome":"Musculação","duracao_min":60,"esforco":7},{"tipo":"corrida","nome":"Corrida","duracao_min":30,"fc_media":152}]}');
  expect(r).toHaveLength(2);
  expect(r[1]).toMatchObject({ tipo: 'corrida', duracao_min: 30, fc_media: 152, esforco: null, kcal_aparelho: null });
});
it('fora de faixa vira null, não erro', () => {
  const [a] = parsearAtividades('{"atividades":[{"tipo":"corrida","nome":"x","duracao_min":0,"esforco":15,"fc_media":400,"distancia_km":-1}]}');
  expect(a).toMatchObject({ duracao_min: null, esforco: null, fc_media: null, distancia_km: null });
});
it('número como string com unidade', () => {
  const [a] = parsearAtividades('{"atividades":[{"tipo":"corrida","nome":"x","duracao_min":"30 min","kcal_aparelho":"312 kcal"}]}');
  expect(a).toMatchObject({ duracao_min: 30, kcal_aparelho: 312 });
});
it('slug desconhecido vira exercicio_generico', () => {
  expect(parsearAtividades('{"atividades":[{"tipo":"quidditch","nome":"Quidditch","duracao_min":40}]}')[0].tipo).toBe('exercicio_generico');
});
it('lista vazia é válida', () => { expect(parsearAtividades('{"atividades":[]}')).toEqual([]); });
it('lixo vira IA_RESPOSTA_INVALIDA', () => {
  expect(() => parsearAtividades('não sei')).toThrow(AppError);
});
it('visão sem descrição monta a partir dos nomes', () => {
  expect(parsearAtividadesVisao('{"atividades":[{"tipo":"corrida","nome":"Corrida","duracao_min":30}]}').descricao).toBe('Corrida');
});
```

- [ ] **Step 2:** `npx vitest run src/ai/parseAtividade.test.ts` → FAIL.
- [ ] **Step 3:** Implementar. Faixas iguais às CHECKs da migration 010 (duração 1–1440, esforço 0–10 inteiro, FC 40–230, distância > 0, kcal ≥ 0); fora delas → `null`. Máximo 20 atividades.
- [ ] **Step 4:** → PASS.
- [ ] **Step 5: Commit** — `git commit -m "Saldo: prompt e parsing de atividades da IA"`

---

### Task 5: Provedores de IA interpretam atividades

**Files:**
- Modify: `backend/src/ai/tipos.ts`, `backend/src/ai/openai.ts`, `backend/src/ai/gemini.ts`, `backend/src/ai/index.ts` (reexport de tipos)

**Interfaces:**
- Consumes: Task 4.
- Produces em `ProvedorIA`:
  - `interpretarAtividadeTexto(texto: string): Promise<AtividadeLida[]>`
  - `interpretarAtividadeImagem(base64: string, mimetype: string): Promise<{ atividades: AtividadeLida[]; descricao: string }>`
  - `interpretarAtividadeAudio(caminho: string, mimetype: string): Promise<{ transcricao: string; atividades: AtividadeLida[] }>`

- [ ] **Step 1:** Gemini: três funções novas usando o `interpretar<T>` existente com `INSTRUCAO_ATIVIDADE` e os parsers da Task 4.
- [ ] **Step 2:** OpenAI: extrair de `interpretarTexto`/`interpretarImagem` um helper privado `pedirJson<T>(ctx, modelo, sistema, usuario, converter, contar)` (comportamento idêntico para comida) e implementar as três funções de atividade com ele; áudio = `transcreverAudio` + chat com `INSTRUCAO_ATIVIDADE`.
- [ ] **Step 3:** O log (`ai/log.ts`) não muda: a contagem passa a ser "itens" (atividades ou alimentos).
- [ ] **Step 4: Verificar** — `npm run typecheck && npm test` verdes (os testes de `respostaGemini`/`parse` provam que a comida não mudou).
- [ ] **Step 5: Commit** — `git commit -m "Saldo: provedores de IA interpretam atividades por texto, foto e áudio"`

---

### Task 6: Modo preguiçoso como regra compartilhada (backend)

**Files:**
- Create: `backend/src/domain/modoPreguicoso.ts`, `backend/src/domain/modoPreguicoso.test.ts`
- Modify: `backend/src/routes/registros.ts` (`montarInterpretacao` usa a função)
- Modify: `CLAUDE.md` (Convenções)

**Interfaces:**
- Produces: `gravarSePreguicoso<T>(perfil: Pick<Perfil, 'modo_preguicoso'>, completa: boolean, gravar: () => Promise<T>): Promise<T | undefined>`

- [ ] **Step 1: Testes**

```ts
it('preguiçoso + completa grava', async () => {
  const gravar = vi.fn(async () => 'ok');
  expect(await gravarSePreguicoso({ modo_preguicoso: true }, true, gravar)).toBe('ok');
  expect(gravar).toHaveBeenCalledOnce();
});
it('preguiçoso + incompleta não grava', async () => {
  const gravar = vi.fn(async () => 'ok');
  expect(await gravarSePreguicoso({ modo_preguicoso: true }, false, gravar)).toBeUndefined();
  expect(gravar).not.toHaveBeenCalled();
});
it('sem modo preguiçoso nunca grava', async () => {
  const gravar = vi.fn(async () => 'ok');
  expect(await gravarSePreguicoso({ modo_preguicoso: false }, true, gravar)).toBeUndefined();
  expect(gravar).not.toHaveBeenCalled();
});
```

- [ ] **Step 2:** → FAIL. **Step 3:** implementar. **Step 4:** → PASS.
- [ ] **Step 5:** Em `montarInterpretacao`, trocar o `if` por `interpretacao.registro = await gravarSePreguicoso(perfil, dados.alimentos.length > 0, () => criarRegistro({...}))` (mesmos argumentos de hoje; não atribuir `undefined` se o contrato exigir ausência — usar spread condicional).
- [ ] **Step 6:** `CLAUDE.md`, seção Convenções, nova linha: "Todo módulo com entrada por IA usa `gravarSePreguicoso` (backend) e `useFluxoIA` (frontend): o modo preguiçoso vale para tudo."
- [ ] **Step 7:** `npm run typecheck && npm test` verdes. Manual: com modo preguiçoso ligado, registrar comida por texto ainda grava direto.
- [ ] **Step 8: Commit** — `git commit -m "Modo preguiçoso vira regra compartilhada (gravarSePreguicoso)"`

---

### Task 7: Banco e repositório de atividades

**Files:**
- Create: `backend/src/db/migrations/010_atividades.sql`
- Modify: `backend/src/db/index.ts` (helper de transação)
- Create: `backend/src/repos/atividades.ts`

**Interfaces:**
- Consumes: `MetodoCalculo`, `PerfilUsado`, `SlugAtividade` (Task 3); `TipoEntrada`.
- Produces:
  - `db/index.ts`: `transacao<T>(fn: (c: pg.PoolClient) => Promise<T>): Promise<T>` (BEGIN/COMMIT/ROLLBACK, `release` no finally).
  - `repos/atividades.ts`:
    - `interface Atividade` e `interface EntradaAtividade` exatamente como no spec (seção API), com `realizada_em`/`criado_em` em ISO string.
    - `interface NovaAtividade { tipo; nome; duracao_min; esforco; fc_media; distancia_km; kcal_aparelho; kcal_aparelho_ativas; kcal; metodo_calculo; perfil_usado: PerfilUsado }`
    - `criarEntradaComAtividades(userId: string, entrada: { tipo_entrada: TipoEntrada; descricao_bruta: string; midia_url: string | null }, atividades: NovaAtividade[], realizadaEm: Date): Promise<{ entrada: EntradaAtividade; atividades: Atividade[] }>` — numa `transacao`.
    - `buscarAtividade(userId: string, id: string): Promise<{ atividade: Atividade; entrada: EntradaAtividade | null; perfil_usado: PerfilUsado } | null>`
    - `atualizarAtividade(userId: string, id: string, campos: Partial<NovaAtividade>): Promise<Atividade | null>`
    - `apagarAtividade(userId: string, id: string): Promise<{ apagou: boolean; midiaOrfa: string | null }>` — numa `transacao`: apaga a atividade; se a entrada ficou sem atividades, apaga a entrada e devolve o `midia_url` dela.
    - `listarAtividadesNoIntervalo(userId: string, inicio: Date, fim: Date): Promise<Atividade[]>` (por `realizada_em`, ordem crescente)
    - `midiasAntigasAtividades(antesDe: Date): Promise<string[]>` · `limparMidiasAntigasAtividades(antesDe: Date): Promise<void>` (mesmo padrão de `repos/registros.ts`).

- [ ] **Step 1:** Migration 010 exatamente como no spec ("Modelo de dados"), incluindo `kcal_aparelho_ativas`.
- [ ] **Step 2:** `transacao` e o repo.
- [ ] **Step 3: Verificar** — `npm run typecheck`; `npm run migrate` no banco de dev aplica 010; em `psql`, inserir uma atividade com `esforco = 15` falha pela CHECK.
- [ ] **Step 4: Commit** — `git commit -m "Saldo: tabelas de atividades e repositório"`

---

### Task 8: Rotas de atividades e de saldo

**Files:**
- Create: `backend/src/routes/atividades.ts`, `backend/src/routes/saldo.ts`
- Create: `backend/src/domain/atividadesEntrada.ts`, `backend/src/domain/atividadesEntrada.test.ts`
- Modify: `backend/src/lib/erros.ts` (`PERFIL_INCOMPLETO: 400`), `backend/src/app.ts`, `backend/src/index.ts` (limpeza de mídia)
- Modify: `docs/api-contract.md`

**Interfaces:**
- Consumes: Tasks 2–7.
- Produces:
  - `atividadesEntrada.ts`: `atividadesCompletas(lidas: AtividadeLida[]): boolean` (≥ 1 e todas com `duracao_min`) · `previaDe(lidas: AtividadeLida[], corpo: PerfilUsado): Array<{ kcal: number | null; metodo_calculo: MetodoCalculo | null }>` (null onde falta duração).
  - Endpoints exatamente como no spec (seção API): `POST /api/atividades/texto|foto|audio`, `POST /api/atividades/previa`, `POST /api/atividades/confirmar`, `GET|PATCH|DELETE /api/atividades/:id`, `GET /api/saldo/dia`. A resposta de interpretação tem `gravado?: { entrada, atividades }` quando o modo preguiçoso gravou.

- [ ] **Step 1: Testes de `atividadesEntrada`**

```ts
const lida = (p: Partial<AtividadeLida>): AtividadeLida => ({ tipo: 'corrida', nome: 'Corrida', duracao_min: 30, esforco: null, fc_media: null, distancia_km: null, kcal_aparelho: null, kcal_aparelho_ativas: null, ...p });
it('completa só se todas têm duração', () => {
  expect(atividadesCompletas([lida({}), lida({ tipo: 'musculacao' })])).toBe(true);
  expect(atividadesCompletas([lida({}), lida({ duracao_min: null })])).toBe(false);
  expect(atividadesCompletas([])).toBe(false);
});
it('prévia deixa null onde falta duração', () => {
  expect(previaDe([lida({ fc_media: 150 }), lida({ duracao_min: null })], H)).toEqual([
    { kcal: 403.8, metodo_calculo: 'frequencia_cardiaca' },
    { kcal: null, metodo_calculo: null },
  ]);
});
```
(`H` como na Task 3.)

- [ ] **Step 2:** → FAIL. **Step 3:** implementar. **Step 4:** → PASS.
- [ ] **Step 5: `routes/atividades.ts`.** Seguir o molde de `routes/registros.ts`: limitador próprio com a mesma configuração do `limiteIA`, `comUpload(uploadImagem|uploadAudio)`, `realizada_em` validado com `criadoEmValido` antes da IA (futuro → `400 VALIDACAO`), arquivo apagado do disco se falhar antes de gravar. Perfil: `perfilUsadoDe(perfil, perfil.peso_kg)`; `null` → `AppError('PERFIL_INCOMPLETO', 'complete peso, altura, idade e sexo no perfil para calcular o gasto')` **antes** de chamar a IA. Gravação via `gravarSePreguicoso(perfil, atividadesCompletas(lidas), …)`. `confirmar`/`PATCH` calculam kcal no servidor com `calcularKcal` (PATCH usa o `perfil_usado` guardado). `DELETE` apaga o arquivo de `midiaOrfa` depois do commit. Atividade de outro usuário → `404 NAO_ENCONTRADO`.
- [ ] **Step 6: `routes/saldo.ts`** — `GET /dia?data=`: `intervaloDoDia`; comeu = soma de `calorias_total` de `listarNoIntervalo` (leitura só); peso = `pesoDoDia(await listarPesagens(id), fim, perfil.peso_kg)`; `perfilUsadoDe` → se `null`, `perfil_completo:false` e `tmb/base_kcal/gasto_total/saldo/peso_kg_usado` conforme o spec; atividades do intervalo; `montarSaldo`.
- [ ] **Step 7:** Montar `/api/atividades` e `/api/saldo` em `app.ts` com `autenticar`. Em `index.ts`, `limparMidias` também limpa `midiasAntigasAtividades`.
- [ ] **Step 8:** `docs/api-contract.md`: tipos `Atividade`, `EntradaAtividade`, `InterpretacaoAtividade`, todas as rotas, código `PERFIL_INCOMPLETO` na lista de códigos.
- [ ] **Step 9: Verificar** — `npm run typecheck && npm test`; com `npm run dev` e um token: `POST /api/atividades/texto {"texto":"treinei 1h de musculação e corri 30 min, FC 150"}` devolve 2 atividades com prévia; `confirmar` → 201; `GET /api/saldo/dia` mostra as duas e o saldo; `DELETE` → 204.
- [ ] **Step 10: Commit** — `git commit -m "Saldo: rotas de atividades e do saldo do dia"`

---

### Task 9: `useFluxoIA` genérico (frontend) e comida passa a usá-lo

**Files:**
- Create: `frontend/src/captura/useFluxoIA.ts`
- Modify: `frontend/src/captura/useEntradaIA.ts`

**Interfaces:**
- Produces:
```ts
export function useFluxoIA<I, C>(opcoes: {
  foiGravado: (resultado: I) => boolean;
  aoGravar: () => Promise<void>;
  aoFalhar: (erro: unknown) => void;
}): {
  pendente: { interpretacao: I; criadoEm: string | undefined; extra?: C } | null;
  textoCarregando: string | null;
  executar: (texto: string, criadoEm: string | undefined, chamada: () => Promise<I>) => Promise<void>;
  abrir: (interpretacao: I, criadoEm: string | undefined, extra?: C) => void;
  fechar: () => void;
}
```

- [ ] **Step 1:** Mover para `useFluxoIA` o estado `pendente`/`textoCarregando` e o `executar` de `useEntradaIA` (overlay → chamada → "gravou: `aoGravar`; senão abre pendente"; erro → `aoFalhar`).
- [ ] **Step 2:** `useEntradaIA` passa a compor `useFluxoIA<Interpretacao, { daSalva: boolean }>` com `foiGravado: (r) => r.registro !== undefined`; a interface `Entrada` exportada não muda.
- [ ] **Step 3: Verificar** — `cd frontend && npm run typecheck && npm test`; manual: registrar comida por texto com e sem modo preguiçoso e pela refeição salva — mesmo comportamento de antes.
- [ ] **Step 4: Commit** — `git commit -m "useFluxoIA: fluxo IA→confirmação genérico; comida passa a usar"`

---

### Task 10: Aba saldo e tela do dia

**Files:**
- Modify: `frontend/src/lib/types.ts`, `frontend/src/lib/api.ts`
- Modify: `frontend/src/layout/abas.ts`, `frontend/src/layout/abas.test.ts`, `frontend/src/layout/Casca.tsx`, `frontend/src/components/tabbar/icones.tsx`, `frontend/src/components/tabbar/LiquidGlassTabBar.tsx`, `frontend/src/components/tabbar/TabBarItem.tsx`, `frontend/src/App.tsx`
- Create: `frontend/src/pages/Saldo.tsx`, `frontend/src/components/saldo/ResumoSaldo.tsx`, `frontend/src/components/saldo/BarrasSaldo.tsx`, `frontend/src/components/saldo/ListaAtividades.tsx`, `frontend/src/components/saldo/barras.ts`, `frontend/src/components/saldo/barras.test.ts`
- Modify: `docs/design.md` (navegação com 6 itens e tela saldo)

**Interfaces:**
- Consumes: contrato da Task 8.
- Produces:
  - `types.ts`: `Atividade`, `EntradaAtividade`, `InterpretacaoAtividade` (com `gravado?`), `SaldoDia`, `MetodoCalculo`, `AtividadeLida`, `EntradaConfirmacaoAtividade` — espelho do contrato.
  - `api.ts`: `saldoDia(data)`, `atividadeTexto(texto, realizada_em?)`, `atividadeFoto(arquivo, realizada_em?)`, `atividadeAudio(audio, realizada_em?)`, `previaAtividades(atividades)`, `confirmarAtividades(entrada)`, `atividade(id)`, `atualizarAtividade(id, campos)`, `apagarAtividade(id)`, `pesagens()`, `registrarPeso(peso_kg)`.
  - `abas.ts`: `IdAba` inclui `'saldo'`; `ROTA_DA_ABA.saldo = '/saldo'`; `abaDaRota('/saldo')` e `abaDaRota('/atividades/x')` → `'saldo'`.
  - `barras.ts`: `segmentosGasto(baseKcal: number, atividades: Array<{ id: string; kcal: number }>, comeu: number): { escala: number; base: number; atividades: Array<{ id: string; pct: number }>; comeuPct: number; passou: boolean }` — percentuais sobre `escala = max(gasto_total, comeu)`.

- [ ] **Step 1: Testes** — em `abas.test.ts`: `expect(abaDaRota('/saldo')).toBe('saldo'); expect(abaDaRota('/atividades/abc')).toBe('saldo'); expect(abaDaRota('/saldox')).toBeNull();`. Em `barras.test.ts`:

```ts
it('gasto maior que comido', () => {
  expect(segmentosGasto(2050, [{ id: 'a', kcal: 380 }, { id: 'b', kcal: 340 }], 1850)).toEqual({
    escala: 2770, base: 74, atividades: [{ id: 'a', pct: 13.7 }, { id: 'b', pct: 12.3 }], comeuPct: 66.8, passou: false,
  });
});
it('comeu mais que gastou: escala é o comido e marca passou', () => {
  const r = segmentosGasto(2000, [], 2500);
  expect(r).toMatchObject({ escala: 2500, base: 80, comeuPct: 100, passou: true });
});
```
(percentuais com 1 casa.)

- [ ] **Step 2:** → FAIL. **Step 3:** implementar `abas.ts` e `barras.ts`. **Step 4:** → PASS.
- [ ] **Step 5: Tab bar.** Item `{ id: 'saldo', rotulo: 'saldo', icone: <IconeSaldo /> }` em `Casca.tsx` entre social e calendário; `IconeSaldo` desenhado no estilo dos ícones de `icones.tsx` (balança). Em `LiquidGlassTabBar`, `meio = Math.floor(itens.length / 2)` (com 4 itens dá o mesmo 2; com 5 deixa saldo à direita do `+`). Em `TabBarItem`, `width: 66` → `56`. Conferir em 360 px de largura que nada transborda.
- [ ] **Step 6: Tela `Saldo.tsx`** (rota `saldo` dentro da `Casca`), layout B do spec: `NavegacaoDia` (mesmo `?data=` da Home); `ResumoSaldo` com os três números (comeu · gastou · saldo; cor do saldo pela regra "Cor do saldo" do spec, nunca `error`); `BarrasSaldo` usando `segmentosGasto` no estilo de `components/inicio/SaldoDia.tsx`, com a frase "déficit de X se parar por aqui" / "X kcal a mais" e, na legenda, o chip `⚖ {peso_kg_usado} kg ›` → `/perfil/peso`; `ListaAtividades` (hairline; toque → `/atividades/:id`). Perfil incompleto: aviso com atalho para `/perfil/dados`.
- [ ] **Step 7:** `docs/design.md`: navegação com 6 itens e seção curta da tela saldo.
- [ ] **Step 8: Verificar** — `npm run typecheck && npm test && npm run build`; no navegador (`npm run dev` dos dois lados): a aba aparece, navega entre dias, mostra o saldo do dia com as atividades criadas na Task 8, claro e escuro.
- [ ] **Step 9: Commit** — `git commit -m "Saldo: aba e tela do dia (comeu × gastou × saldo)"`

---

### Task 11: Registrar atividade (texto, áudio, print) com confirmação

**Files:**
- Modify: `frontend/src/components/EntradaTexto.tsx` (props opcionais `titulo` e `placeholder`, defaults iguais aos de hoje)
- Create: `frontend/src/components/saldo/RegistrarAtividade.tsx`, `frontend/src/components/saldo/ConfirmacaoAtividade.tsx`, `frontend/src/components/saldo/useRegistroAtividade.ts`
- Modify: `frontend/src/pages/Saldo.tsx`, `frontend/src/pages/Configuracoes.tsx` (texto do modo preguiçoso)

**Interfaces:**
- Consumes: `useFluxoIA` (Task 9); API (Task 10).
- Produces: `useRegistroAtividade(data: string, aoGravar: () => Promise<void>)` → `{ enviarTexto, enviarAudio, enviarPrint, pendente, textoCarregando, confirmar, descartar }`, compondo `useFluxoIA<InterpretacaoAtividade, never>` com `foiGravado: (r) => r.gravado !== undefined`. `realizada_em` = `criadoEmParaDia(data, new Date())` de `captura/retroativo.ts` (dia passado ou agora).

- [ ] **Step 1:** Botão "registrar atividade" (estilo `BotaoCta`) abre um menu com texto · áudio · print. Texto usa `EntradaTexto` com `titulo="o que você fez?"` e `placeholder="treinei 1h de musculação pesado e corri 30 min, FC média 150"`; áudio usa `GravadorAudio`; print usa `<input type="file" accept="image/*">` sem `capture` (igual a `MenuCaptura`). Desabilitado com perfil incompleto.
- [ ] **Step 2:** `ConfirmacaoAtividade`: lista editável (tipo do catálogo, nome, duração, esforço 0–10, FC, distância); duração vazia destacada e bloqueando "confirmar"; adicionar/remover atividade; kcal de cada linha vem de `api.previaAtividades` chamada com debounce de 400 ms a cada edição.
- [ ] **Step 3:** Confirmar → `api.confirmarAtividades` → recarrega a tela. Modo preguiçoso com tudo completo → grava direto e só recarrega.
- [ ] **Step 4:** `Configuracoes.tsx`: texto ao lado do interruptor do modo preguiçoso passa de "sem confirmação" para "sem confirmação (comida e atividades)".
- [ ] **Step 5: Verificar** — typecheck, test, build; no navegador: texto com duas atividades → confirmação com duas linhas → editar duração muda a kcal → confirmar → aparecem no saldo; repetir com modo preguiçoso ligado (grava direto) e com "corri" sem duração (abre confirmação); print de um app de corrida → lê distância/tempo/kcal.
- [ ] **Step 6: Commit** — `git commit -m "Saldo: registrar atividade por texto, áudio e print com confirmação"`

---

### Task 12: Detalhe da atividade

**Files:**
- Create: `frontend/src/pages/DetalheAtividadePage.tsx`
- Modify: `frontend/src/App.tsx` (rota `/atividades/:id` fora da `Casca`, protegida)

**Interfaces:**
- Consumes: `api.atividade`, `api.atualizarAtividade`, `api.apagarAtividade`.

- [ ] **Step 1:** Página no padrão de `DetalheItemPage`: nome, data/hora, "registrada por texto|áudio|print", kcal grandes + linha do método ("pela frequência cardíaca média (Keytel 2005)" / "pela tabela de esforço (Compendium 2024)" / "pelo seu aparelho"), dados editáveis (salvar → `PATCH` → kcal recalculada), "o que você mandou" (imagem de `midia_url`, ou texto/transcrição de `descricao_bruta`), "apagar atividade" com `useConfirmacao`. Voltar → `/saldo?data=<dia da atividade>`.
- [ ] **Step 2: Verificar** — typecheck, build; no navegador: abrir corrida e musculação, editar duração, apagar a única atividade de um print (o arquivo some de `uploads/`).
- [ ] **Step 3: Commit** — `git commit -m "Saldo: tela de detalhe da atividade"`

---

### Task 13: Tela de peso no perfil com gráfico

**Files:**
- Modify: `frontend/package.json` (recharts + react-is)
- Create: `frontend/src/pages/perfil/PesoPage.tsx`, `frontend/src/lib/peso.ts`, `frontend/src/lib/peso.test.ts`
- Modify: `frontend/src/App.tsx` (rota `/perfil/peso`), `frontend/src/pages/Configuracoes.tsx` (item "peso" na seção "perfil")

**Interfaces:**
- Produces: `lerPeso(texto: string): number | null` — aceita vírgula ou ponto, 20–400, arredonda a 1 casa; resto → `null`.

- [ ] **Step 1: Testes**

```ts
it('aceita vírgula e ponto', () => { expect(lerPeso('82,4')).toBe(82.4); expect(lerPeso(' 82.45 ')).toBe(82.5); });
it('recusa lixo e fora de faixa', () => { expect(lerPeso('abc')).toBeNull(); expect(lerPeso('0')).toBeNull(); expect(lerPeso('401')).toBeNull(); expect(lerPeso('')).toBeNull(); });
```

- [ ] **Step 2:** → FAIL. **Step 3:** implementar. **Step 4:** → PASS.
- [ ] **Step 5: Dependência.** Escolher a versão 3.x mais recente do recharts publicada **há pelo menos 14 dias** (`npm view recharts time --json`), instalar com versão exata (`npm i -E recharts@<versão> react-is@<versão compatível com o React instalado>`), e checar `npm audit` sem alertas novos.
- [ ] **Step 6: `PesoPage`** (com `SubTela`, título "peso", voltar → `/configuracoes`): campo "registrar peso de hoje" (`inputMode="decimal"`, `lerPeso`, botão gravar → `api.registrarPeso` → recarrega); abaixo, `LineChart` do recharts com `pesagens()` (eixo X por data, Y em kg), cores do tema via `paleta(theme)`/`useTheme`, sem animação quando `useReducedMotion`. Estado vazio: frase curta em texto mudo.
- [ ] **Step 7:** `Configuracoes.tsx`, seção "perfil": `LinhaLista rotulo="peso"` com valor `{peso_kg} kg` → `/perfil/peso`.
- [ ] **Step 8: Verificar** — typecheck, test, build; no navegador: registrar 82,4 → ponto novo no gráfico; o chip do saldo mostra o peso; trocar o peso em "editar dados" também cria ponto; tema escuro legível.
- [ ] **Step 9: Commit** — `git commit -m "Peso: tela no perfil com registro e gráfico (recharts)"`

---

### Task 14: Revisão final e PR

- [ ] **Step 1:** `backend`: `npm run typecheck && npm test && npm run build`; `frontend`: `npm run typecheck && npm test && npm run build` — tudo verde.
- [ ] **Step 2:** `code-reviewer` na branch inteira; `security-reviewer` (upload de print, rotas novas, `midia_url` vindo do cliente no `confirmar`). Corrigir o que for real.
- [ ] **Step 3:** Conferir o spec seção por seção contra o código (anti-objetivo "dieta não muda": tela inicial, calendário, relatório idênticos).
- [ ] **Step 4:** Push da branch e PR para `main` com resumo + como testar.
