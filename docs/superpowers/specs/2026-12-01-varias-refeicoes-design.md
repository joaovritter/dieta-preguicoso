# Várias refeições numa entrada — design

## Intenção

Hoje cada envio de comida (texto, áudio ou foto) vira **um** registro, numa refeição escolhida
pelo horário. Quem é preguiçoso manda tudo de uma vez: "café da manhã: 2 ovos e uma fatia de
queijo; almoço: arroz, feijão e frango". O app deve entender isso e gravar **um registro por
refeição citada**, cada um na refeição certa, sem a pessoa mandar uma mensagem por refeição.

## Objetivos

- A IA separa a entrada em grupos por refeição quando a pessoa cita refeições diferentes.
- Cada grupo vira um registro na refeição citada.
- **Horário de cada registro (regra B):** a parte vai para o início do horário da refeição citada.
  - Fica com a hora do envio quando a refeição citada é a mesma do horário atual (almoço às 12:30
    continua 12:30) ou quando o início dela ainda não chegou (o app não aceita registro no futuro).
  - No registro retroativo (lançado num dia passado pelo calendário), o "dia" é o do lançamento.
- Funciona para texto, áudio e foto, com **uma** chamada à IA por envio.
- Tela de confirmação com um bloco por refeição. O modo preguiçoso grava todos direto.

## Não objetivos

- Nenhuma mudança no módulo de atividades (saldo).
- Nenhuma mudança na forma como as refeições são configuradas pela pessoa.
- Nada de separar uma entrada que não cita refeição: sem refeição citada, o comportamento é o de
  hoje (um grupo, refeição pelo horário, hora do envio).

## Antiobjetivos (seria falha mesmo funcionando)

- Inventar separação quando a pessoa não citou refeições (ex.: "arroz, feijão e de sobremesa
  pudim" não vira duas refeições).
- Perder o registro porque a IA devolveu um nome de refeição que não existe: cai no horário,
  nunca em erro.
- Exigir que a pessoa escolha a refeição antes de gravar (princípio do app: nunca perguntar).

## Abordagens consideradas

1. **IA devolve as refeições já separadas (escolhida).** O pedido à IA inclui os nomes das
   refeições da pessoa. A resposta vira
   `{"refeicoes":[{"refeicao":"<nome da lista>"|null,"alimentos":[...]}]}`. O backend casa cada
   nome com a refeição da pessoa e calcula o horário. Uma chamada só, e funciona igual para os
   três tipos de entrada.
2. **Cada alimento marcado com a sua refeição, e o backend agrupa.** Muda menos o formato, mas a
   IA erra mais ao marcar item por item do que ao separar em blocos.
3. **Duas chamadas** (uma separa, outra interpreta cada parte). Dobra custo e tempo, e não
   funciona para áudio e foto, que a IA lê direto.

Também foi descartado separar o texto no código por palavras-chave: não funciona com áudio nem com
refeições de nome personalizado.

## Decisões do desenho

- **Refeições personalizáveis.** Cada pessoa tem as suas (`refeicoes_usuario`: nome, início, fim).
  O prompt recebe a lista de nomes daquela pessoa e pede que `refeicao` seja exatamente um deles,
  ou `null` quando a entrada não cita refeição.
- **Casamento do nome** *(decisão minha)*: sem diferenciar maiúsculas e minúsculas e sem acento.
  Nome desconhecido vale como `null` (refeição pelo horário). Mesma refeição citada duas vezes:
  os grupos se juntam. Grupo sem alimento é descartado. O limite de 40 alimentos vale para a
  entrada inteira.
- **Formato da interpretação** (API). Os campos de topo hoje são `refeicao_sugerida`,
  `alimentos` e `totais`, mais `registro` no modo preguiçoso.
  - Passam a ser `grupos: [{ refeicao_sugerida, alimentos, totais }]`, mais `registros` no modo
    preguiçoso.
  - Ficam como estão: `tipo_entrada`, `descricao_bruta` e `midia_url`.
  - Mudança de contrato sem compatibilidade com o formato antigo, porque o único cliente é o
    frontend deste repositório e ele muda junto.
- **Confirmar em lote.**
  - `POST /api/registros/confirmar` passa a receber
    `{ tipo_entrada, descricao_bruta, midia_url, criado_em?, grupos: [{ refeicao_id, alimentos }] }`
    e grava todos os registros numa transação.
  - A mesma `midia_url` pode estar em todos os registros do lote.
  - As regras de segurança da mídia continuam valendo para o lote: formato `/uploads/`, arquivo
    existente e URL ainda não usada por outra linha.
  - O retry continua idempotente: se a mídia já está em registros do próprio dono, devolve esses
    registros.
- **Apagar** um dos registros não apaga a mídia enquanto outro registro ainda a usa (regra que
  já existe).
- **Feed:** cada registro continua virando um post, então duas refeições geram dois posts com a
  mesma foto ou áudio. Aceito.
- **Modo preguiçoso:** grava todos os grupos com `gravarSePreguicoso` (padrão do CLAUDE.md).
- **Tela de confirmação** *(decisão minha)*:
  - um bloco por grupo, cada um com os chips de refeição, a lista de alimentos editável e o
    total do bloco;
  - um total geral e um botão "confirmar" que grava tudo;
  - remover todos os alimentos de um bloco remove o bloco;
  - com um grupo só, a tela fica igual à de hoje.
- **Horário calculado só no backend, ao gravar** *(ajustado no plano)*. O cliente não manda
  horário por grupo: manda a refeição de cada grupo e, no retroativo, o `criado_em` base. O
  backend aplica a regra B a cada grupo. Assim a regra fica num lugar só, e trocar o chip de
  refeição na confirmação já cai na regra. Por isso `criado_em` sai dos grupos da interpretação.

## Para o construtor decidir

- A redação exata do acréscimo ao prompt.
- Detalhes visuais da tela, dentro do tema e dos componentes que já existem.
- Se o "refeições salvas" (favoritos) precisa de algum ajuste por usar a interpretação.

## Verificação esperada

- Testes de domínio da regra B: café citado às 20h, mesma refeição, refeição futura, ceia que
  cruza a meia-noite e retroativo.
- Testes de casamento de nome: acento, caixa, desconhecido, repetido, grupo vazio.
- Testes de parsing da resposta nova, incluindo resposta só com `alimentos`, que deve continuar
  sendo aceita.
- Teste manual no navegador com uma chamada real à IA em texto multi-refeição e em texto simples.
