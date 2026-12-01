# Referências do cálculo de gasto (módulo saldo)

Conferido em 2026-11-30. Esta é a fonte dos coeficientes e dos METs que entram em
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

## Tabela de MET

`met` = MET bruto do Compendium (gasto absoluto); o repouso é descontado no cálculo.

| slug | nome | categoria | leve | moderado | vigoroso | código(s) Compendium |
|---|---|---|---|---|---|---|
| musculacao | musculação | forca | 3,5 | 5,0 | 6,0 | 02054 / 02052 / 02050 |
| corrida | corrida | cardio_continuo | 7,5 | 9,3 | 11,8 | 12020 jogging / 12050 (6-6,3 mph) / 12080 (7,5 mph) |
| caminhada | caminhada | cardio_continuo | 2,8 | 3,8 | 5,5 | 17152 / 17190 / 17220 |
| bike | bike | cardio_continuo | 4,3 | 7,0 | 9,0 | 01015 / 01016 / 01017 |
| bike_ergometrica | bike ergométrica / spinning | cardio_continuo | 4,0 | 6,8 | 9,0 | 01214 / 01200 / 01270 |
| natacao | natação | cardio_continuo | 5,8 | 8,0 | 9,8 | 18240 / 18290 / 18230 |
| crossfit | crossfit / funcional | intermitente | 5,0 | 7,5 | 11,0 | 02035 / 02040 / 02214 |
| futebol | futebol | intermitente | 5,0 (nossa escolha) | 7,0 | 9,5 | — / 15610 / 15605 |
| volei | vôlei | intermitente | 3,0 | 4,0 | 6,0 | 15720 / 15710 / 15711 (areia: 15725 = 8,0) |
| basquete | basquete | intermitente | 5,0 | 6,0 | 8,0 | 15070 / 15050 / 15040 |
| tenis | tênis | intermitente | 4,5 | 6,8 | 8,0 | 15685 / 15675 / 15690 |
| beach_tennis | beach tennis | intermitente | 4,5 (nossa escolha) | 6,0 (nossa escolha) | 8,0 (nossa escolha) | sem código; aproximado por tênis duplas 15685/15680 e vôlei de praia 15725 |
| danca | dança | cardio_continuo | 3,0 | 5,5 | 9,8 | 03040 / 03030 / 03031 |
| yoga | yoga | cardio_continuo | 2,3 | 3,0 | 4,0 | 02150 / 02155 / 02160 |
| pilates | pilates | cardio_continuo | 1,8 | 2,8 | 2,8 | 02103 / 02105 / (sem valor maior no Compendium) |
| luta | luta / artes marciais | intermitente | 5,3 | 10,3 | 11,3 | 15425 / 15430 / 15433 |
| remo | remo | cardio_continuo | 5,0 | 7,3 | 11,0 | 02071 / 02070 / 02073 (ergômetro) |
| eliptico | elíptico | cardio_continuo | 4,0 (nossa escolha) | 5,0 | 9,0 | — / 02048 / 02049 |
| escada | escada | cardio_continuo | 4,5 | 6,8 | 9,3 | 17133 / 17131 / 17134 |
| trilha | trilha | cardio_continuo | 3,8 | 5,3 | 7,0 | 17081 / 17082 / 17035 |
| skate | skate | intermitente | 5,0 | 5,0 | 6,0 | 15580 / 15580 / 15582 |
| surfe | surfe | intermitente | 3,0 | 5,0 | 6,8 | 18220 / 18222 / 18221 (remada) |
| hidroginastica | hidroginástica | cardio_continuo | 3,8 | 5,5 | 7,5 | 18356 / 18355 / 18358 |
| alongamento | alongamento | cardio_continuo | 2,3 | 2,3 | 2,3 | 02101 (valor único) |
| exercicio_generico | exercício genérico | intermitente | 3,5 (nossa escolha) | 5,0 (nossa escolha) | 8,0 (nossa escolha) | sem equivalente; referência: academia geral 02060 = 5,5 |

Notas para quem implementa:
- Categoria só importa para o método de FC: `cardio_continuo` pode usar Keytel; `intermitente` e `forca` caem em MET. Dança, yoga, pilates, alongamento e hidroginástica foram marcados `cardio_continuo` por serem contínuos, mas a FC deles é pouco confiável para Keytel (amostra de esteira/bicicleta); se preferir prudência, trocar para `intermitente` não muda nenhum MET.
- Luta moderado (10,3) é o valor do Compendium para "ritmo moderado" e é alto; mantido por fidelidade.
- Corrida com distância e duração pode usar a velocidade (códigos 12028-12130, ex.: 6 mph = 9,3; 8 mph = 12,0). Fora do escopo desta tabela.
