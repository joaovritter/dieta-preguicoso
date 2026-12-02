# Referências do cálculo de gasto (módulo saldo)

Conferido em 2026-12-02 (revisão do gasto; ver "Revisão de 2026-12-02"). Esta é a fonte dos coeficientes e dos METs que entram em
`backend/src/domain/gasto.ts` e `domain/catalogoAtividades.ts`.

## Fontes

| Fonte | Tipo | Usada para |
|---|---|---|
| Keytel LR, Goedecke JH, Noakes TD, Hiiloskorpi H, Laukkanen R, van der Merwe L, Lambert EV. *Prediction of energy expenditure from heart rate monitoring during submaximal exercise.* J Sports Sci 2005;23(3):289-97. doi 10.1080/02640410470001730089 (PMID 15966347) | artigo original — **não lido** (PubMed e a editora bloqueiam acesso automático) | equação de FC |
| Keytel LR. *Application and development of indirect measures of free-living energy expenditure.* Tese de PhD, Univ. de Cape Town, 2004 — capítulo 4 (https://open.uct.ac.za/bitstreams/747719f4-2e40-4142-85da-716b5dd763bc/download) | **primária indireta**: tese da própria autora, de onde sai o artigo | coeficientes, unidades, validação |
| Herrmann SD, Willis EA, Ainsworth BE, et al. *2024 Adult Compendium of Physical Activities.* J Sport Health Sci 2024;13(1). doi 10.1016/j.jshs.2023.10.010 (PMC10818145) | primária | definição de MET, limites do uso individual |
| pacompendium.com — [tabela completa em PDF](https://pacompendium.com/wp-content/uploads/2025/02/1_2024-adult-compendium_1_2024.pdf), páginas "Adult Compendium" e "Corrected METs" | primária | códigos e valores de MET |
| Apple — [Close Your Rings](https://www.apple.com/watch/close-your-rings/) | oficial | kcal ativas |
| Garmin — FAQ citada em [fórum Garmin](https://forums.garmin.com/apps-software/mobile-apps-web/f/garmin-connect-web/318510/garmin-connect-calorie-sum-up-rest-calories-and-active-calories) | **secundária** (transcrição de usuário; página oficial não localizada) | ativas × totais |
| Strava — [Calorie calculation](https://support.strava.com/en-us/articles/15402159-how-does-strava-calculate-calories) | oficial | origem das kcal |
| Tanaka H, Monahan KD, Seals DR. *Age-predicted maximal heart rate revisited.* J Am Coll Cardiol 2001;37(1):153-6. doi 10.1016/S0735-1097(00)01054-8 | artigo original | FCmáx = 208 − 0,7 × idade (limiar do método FC) |
| Keytel et al. 2005, resumo no PubMed (PMID 15966347) | **só resumo lido** | faixa de derivação: 35/62/80% do VO2max ≈ 57/77/90% da FCmáx |
| Ceesay SM et al. *Br J Nutr* 1989;61(2):175-86 (método FLEX-HR) | citada, não lida | lógica análoga: FC só vale acima de um limiar |
| CDC — [Measuring physical intensity](https://www.cdc.gov/physical-activity-basics/measuring/index.html) | oficial | faixas de esforço 0–10 (moderado 5–6, vigoroso 7–8+) |
| Mitchell et al. 2024, *Sports Med* 54(9):2357-72. doi 10.1007/s40279-024-02047-8 | artigo | METs medidos de treino resistido (3–8) |
| Phillips & Ziuraitis (protocolo ACSM 1 série: 3,9 H / 4,2 M MET) | **só resumo lido** | musculação |
| Willis EA et al. 2019, *J Phys Act Health* 16(6):470-6. doi 10.1123/jpah.2017-0585 | artigo | crossfit: aula HIFT completa medida (K4b2) 8,5 ± 1,4 MET, faixa 5,5–11,6 |
| Brandt et al. 2025, *Front Physiol* 16:1519240. doi 10.3389/fphys.2025.1519240 | artigo | hyrox: mediu só FC (média 171 bpm, ~59% do tempo correndo), sem gasto |
| Crisafulli A et al. 2009, *Appl Physiol Nutr Metab* 34(2):143-50. doi 10.1139/H09-002 | artigo | luta simulada de muay thai em atletas: 9,4 MET |
| Poulios A et al. 2026, *Biol Sport* 43:449-61. doi 10.5114/biolsport.2026.154146 | artigo | futebol: 60 min medidos com analisador de gases, 6,7 MET |
| Patente USPTO 10835136 (reproduz a equação) | **secundária** | conferência cruzada dos coeficientes |

## Conclusões das 4 checagens

### 1. Coeficientes de Keytel 2005 — CONFIRMADOS (via tese da autora)
A tese (p. 117) traz o "segundo modelo, sem medida de condicionamento", idêntico ao do spec,
em **kJ/min** (`gênero` = 1 homem, 0 mulher; FC em bpm, peso em kg, idade em anos):

- Homem: `−55,0969 + 0,6309·FC + 0,1988·peso + 0,2017·idade`
- Mulher: `−20,4022 + 0,4472·FC − 0,1263·peso + 0,074·idade`

Dividir por 4,184 dá kcal/min, como no spec. A patente USPTO 10835136 reproduz os mesmos números.
Limites a respeitar (já refletidos no spec): amostra de 115 pessoas (~30 anos), esteira e
cicloergômetro em esforço submáximo, então só `cardio_continuo`. Sem VO2max, o modelo explica 73,4%
da variância (r = 0,857) e, na amostra independente de validação, r = 0,77 (59%); limites de
concordância de 95% de cerca de ±19 kJ/min (≈ ±4,5 kcal/min) em torno do viés. Tudo isso reforça o
texto "estimativa" na UI. A equação estima o gasto total durante o exercício (gás respiratório),
portanto subtrair o repouso é correto. Ressalva: não li o PDF do artigo, só a tese e duas reproduções.

### 2. "MET × 3,5 × peso/200 − repouso real" — PARCIALMENTE CONFIRMADO (texto do spec ajustado)
- `kcal/min = MET × 3,5 × peso / 200` é a conversão padrão (1 MET = 3,5 ml/kg/min ≈ 1 kcal/kg/h; 5 kcal por litro de O2). O Compendium 2024 define assim (seção 2.5 do artigo).
- O Compendium **não prescreve** subtrair o repouso. Ele diz que serve como ponto de partida, "não reflete valores individuais precisos de gasto", e cita Kozey et al. 2010 (J Phys Act Health 7:508-516): o MET padrão difere do MET relativo ao RMR individual (Harris-Benedict); a página "Corrected METs" divide 3,5 pelo RMR previsto e diz que o MET padrão **subestima** o MET medido em 89% dos casos (isto é, 3,5 ml/kg/min superestima o repouso da maioria).
- Subtrair o repouso individual do gasto bruto para obter o líquido é a distinção bruto × líquido, coerente com isso e necessária no nosso caso (a base do dia já contém o repouso — anti-objetivo "contar duas vezes"). Mantemos a fórmula; deixa de ser atribuída ao Compendium. O número "10–35%" do spec não foi confirmado e foi removido.
- Subtrair `TMB/1440` (Mifflin, repouso de 1 dia) em vez de 1 MET é a escolha mais fiel à pessoa. Limitação: Mifflin é BMR; o repouso real tende a ser um pouco maior, então o líquido sai ligeiramente superestimado (poucas kcal/h).

### 3. Kcal ativas × totais nos apps — CONFIRMADO
- **Apple:** o anel Move é meta de "calorias ativas", as queimadas "por todo tipo de movimento"; o repouso é separado (Saúde: energia em repouso + ativa = total).
- **Garmin:** (FAQ transcrita, secundária) "calorias totais = ativas + em repouso (RMR)"; e as "calorias da atividade" gravadas incluem **ativas + repouso** do período. Ou seja, o número no print de um treino costuma ser total.
- **Strava:** a ajuda oficial não diz se inclui repouso; usa os valores do parceiro quando enviados.
- Regra do spec confirmada: kcal rotulada "ativas" entra direto; total ou **sem rótulo** → desconta `TMB/1440 × duração`. Como o Strava e outros não rotulam, tratar o sem-rótulo como total é a escolha prudente (evita contar o repouso duas vezes).

### 4. Tabela de MET — preenchida do Compendium 2024
Códigos conferidos linha a linha no PDF oficial. Leve/moderado/vigoroso é nossa escolha entre
entradas do Compendium (a tabela não vem separada assim). Onde o Compendium não tem equivalente,
a célula está marcada **(nossa escolha)**.

## Revisão de 2026-12-02

O resultado anterior parecia generoso. Mudanças:

- **Faixas de esforço:** de 0–3 / 4–6 / 7–10 para **0–4 leve / 5–6 moderado / 7–10 vigoroso** (CDC: moderado = 5–6, vigoroso = 7–8+ numa escala 0–10). `null` continua moderado.
- **Método FC só acima de um limiar:** Keytel só vale com `fc_media >= 0,57 × FCmáx`, com FCmáx de Tanaka (`208 − 0,7 × idade`). 57% da FCmáx é o início da faixa em que Keytel derivou a equação (resumo do PMID 15966347); lógica análoga ao FLEX-HR (Ceesay 1989). Abaixo disso a FC não separa esforço de repouso, então cai no MET (esforço informado, ou moderado) e `metodo_calculo` grava `met`.
- **Teto no Keytel (decisão nossa):** o líquido do Keytel não passa do líquido do MET **vigoroso** da mesma atividade e duração.
- **Musculação, crossfit e luta caíram:** os METs antigos eram o tempo sob carga ou ritmo de atleta, não a sessão inteira. Musculação: o 6,0 do 02050 é o tempo sob carga; a sessão tem descanso, então 3,0 / 4,0 / 5,0 (Compendium 02054 = 3,5 e 02052 = 5,0 como teto; Mitchell 2024; Phillips & Ziuraitis). Crossfit: aula medida em 8,5 ± 1,4 (Willis 2019), então 5,5 / 8,0 / 10,0. Luta: 15430 = 10,3 é ritmo contínuo de atleta; 7,5 / 9,5 são nossa escolha para aula (Crisafulli 2009: 9,4 em luta simulada).
- **Ajustes menores:** natação moderado 8,0 → 7,0 (aula tem pausas na borda); dança moderado 5,0 (03033) e vigoroso 8,0 (02006); tênis 4,5 / 6,0 / 8,0; futebol vigoroso 8,5 (moderado confirmado por Poulios 2026); remo vigoroso 10,0.
- **Slugs novos:** `esteira` (caminhada em esteira 0%; inclinação não entra no cálculo, quem usa inclinação forte marca esforço alto; corrida na esteira é `corrida`), `hyrox` e `escada_simulada`.

## Tabela de MET

`met` = MET bruto do Compendium (gasto absoluto); o repouso é descontado no cálculo.

| slug | nome | categoria | leve | moderado | vigoroso | código(s) Compendium |
|---|---|---|---|---|---|---|
| musculacao | musculação | forca | 3,0 (nossa escolha) | 4,0 (nossa escolha) | 5,0 | 02054 e 02052 como teto (3,5 / 5,0); 02050 = 6,0 é tempo sob carga, não a sessão; Mitchell 2024; Phillips & Ziuraitis |
| corrida | corrida | cardio_continuo | 7,5 | 9,3 | 11,8 | 12020 jogging / 12050 (6-6,3 mph) / 12080 (7,5 mph) |
| caminhada | caminhada | cardio_continuo | 2,8 | 3,8 | 5,5 | 17152 / 17190 / 17220 |
| esteira | esteira | cardio_continuo | 3,0 | 3,8 | 5,8 | 17349 (2,0–2,4 mph) / 17355 (3,0–3,4 mph) / 17361 (4,0–4,4 mph), 0% de inclinação |
| bike | bike | cardio_continuo | 4,3 | 7,0 | 9,0 | 01015 / 01016 / 01017 |
| bike_ergometrica | bike ergométrica / spinning | cardio_continuo | 4,0 | 6,8 | 9,0 | 01214 / 01200 / 01270 |
| natacao | natação | cardio_continuo | 5,8 | 7,0 (nossa escolha) | 9,8 | 18240 / — / 18230 (18290 = 8,0 é crawl contínuo) |
| crossfit | crossfit / funcional | intermitente | 5,5 | 8,0 | 10,0 (nossa escolha) | Willis 2019: aula HIFT medida 8,5 ± 1,4, faixa 5,5–11,6 |
| hyrox | hyrox | intermitente | 6,5 (nossa escolha) | 8,5 (nossa escolha) | 10,5 (nossa escolha) | sem gasto medido; Brandt 2025 mediu só FC; estimado como corrida moderada + estações funcionais do Compendium |
| futebol | futebol | intermitente | 5,0 (nossa escolha) | 7,0 | 8,5 (nossa escolha) | — / 15610 (Poulios 2026: 6,7 medido) / — (15605 = 9,5 é competitivo) |
| volei | vôlei | intermitente | 3,0 | 4,0 | 6,0 | 15720 / 15710 / 15711 (areia: 15725 = 8,0) |
| basquete | basquete | intermitente | 5,0 | 6,0 | 8,0 | 15070 / 15050 / 15040 |
| tenis | tênis | intermitente | 4,5 | 6,0 | 8,0 | 15685 / 15680 (duplas) / 15690 (simples) |
| beach_tennis | beach tennis | intermitente | 4,5 (nossa escolha) | 6,0 (nossa escolha) | 8,0 (nossa escolha) | sem código; aproximado por tênis duplas 15685/15680 e vôlei de praia 15725 |
| danca | dança | cardio_continuo | 3,0 | 5,0 | 8,0 | 03040 / 03033 (folclórica moderada) / 02006 (aeróbica alto impacto; 9,8 é balada vigorosa) |
| yoga | yoga | intermitente | 2,3 | 3,0 | 4,0 | 02150 / 02155 / 02160 |
| pilates | pilates | intermitente | 1,8 | 2,8 | 2,8 | 02103 / 02105 / (sem valor maior no Compendium) |
| luta | luta / artes marciais | intermitente | 5,3 | 7,5 (nossa escolha) | 9,5 (nossa escolha) | 15425 (novice, practice) / — / —; 15430 = 10,3 é ritmo de atleta; Crisafulli 2009: 9,4 |
| remo | remo | cardio_continuo | 5,0 | 7,3 | 10,0 (nossa escolha) | 02071 / 02070 / — (02074 = 11,0 é 150–199 W) |
| eliptico | elíptico | cardio_continuo | 4,0 (nossa escolha) | 5,0 | 9,0 | — / 02048 / 02049 |
| escada | escada | cardio_continuo | 4,5 | 6,8 | 9,3 | 17133 / 17131 / 17134 |
| escada_simulada | escada simulada (stairmaster) | cardio_continuo | 6,8 (nossa escolha, = escada 17131) | 9,3 | 9,3 | 02065 (valor único) |
| trilha | trilha | cardio_continuo | 3,8 | 5,3 | 7,0 | 17081 / 17082 / 17035 |
| skate | skate | intermitente | 5,0 | 5,0 | 6,0 | 15580 / 15580 / 15582 |
| surfe | surfe | intermitente | 3,0 | 5,0 | 6,8 | 18220 / 18222 / 18221 (remada) |
| hidroginastica | hidroginástica | intermitente | 3,8 | 5,5 | 7,5 | 18356 / 18355 / 18358 |
| alongamento | alongamento | intermitente | 2,3 | 2,3 | 2,3 | 02101 (valor único) |
| exercicio_generico | exercício genérico | intermitente | 3,5 (nossa escolha) | 5,0 (nossa escolha) | 8,0 (nossa escolha) | sem equivalente; referência: academia geral 02060 = 5,5 |

Notas para quem implementa:
- Categoria só importa para o método de FC: `cardio_continuo` pode usar Keytel (só com FC >= 57% da FCmáx de Tanaka, limitado ao líquido do MET vigoroso); `intermitente` e `forca` caem em MET. Decisão do controlador: yoga, pilates, alongamento e hidroginástica são `intermitente` porque a FC não acompanha o gasto em trabalho isométrico, de baixa intensidade ou aquático (Keytel foi derivado em esteira/bicicleta). Dança permanece `cardio_continuo`.
- Luta moderado: ver a revisão de 2026-12-02 (o 10,3 do Compendium é ritmo de atleta).
- Corrida com distância e duração pode usar a velocidade (códigos 12028-12130, ex.: 6 mph = 9,3; 8 mph = 12,0). Fora do escopo desta tabela.
