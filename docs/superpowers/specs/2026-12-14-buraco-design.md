# Buraco (HTML5 + TypeScript + Phaser + socket.io): design

Data: 2026-12-14. Status: aguardando aprovação do autor.

## Intenção e porquê

Recriar um jogo de Buraco 2x2 em HTML5, a partir de um print de um jogo online
brasileiro (mesa de feltro verde, três adversários, monte com contador, "lixo",
dois mortos, mão do jogador embaixo, ícones de som, ajuda e chat). O autor já fez o
Truco (repositório `raphaelwilker/truco`) e quer o mesmo caminho: jogo local com bots
primeiro, depois multiplayer com servidor autoritativo, reaproveitando o que já existe
no truco (animações, desenho das cartas, sons de carta, infraestrutura de rede).
O objetivo final é jogar com amigos em sala privada e, mais tarde, com desconhecidos.

## Objetivos

- Buraco completo para 4 jogadores em 2 duplas, jogável no navegador, com as regras
  brasileiras mais comuns (seção "Regras").
- Fase 1: você (assento 0) com um parceiro bot (assento 2) contra dois bots (1 e 3).
- Multiplayer (fases 2 e 3) com o mesmo motor rodando no servidor: o servidor
  embaralha, valida e só entrega a cada jogador o que ele pode ver.
- Mesma estética e mesmas animações do truco (distribuição, compra, jogada, descarte),
  mais as animações novas do Buraco (baixar jogo, pegar o lixo, pegar o morto, batida).
- Reaproveitar do truco: verso e frente das cartas (desenhados por código), mecanismo
  de animação por fila de eventos, sons `card-deal` e `card-play`, esqueleto de
  salas/reconexão/bots do servidor.

## Não-objetivos

- Contas, login e ranking persistente (o print mostra "válido para o ranking", fora do escopo).
- Outras variantes (Buraco com 2 ou 3 jogadores, Canasta, Biriba, 108 cartas).
- Reaproveitar a arte do print (logo, avatares): é de terceiros, será recriada.
- Aplicativo nativo. O layout escala, toque é bônus.
- Chat funcional (o ícone existe sem função, como no truco fase 1).
- Música de fundo (o autor pediu só os sons de carta; as 3 músicas do truco pesam
  ~13 MB e ficam de fora até ele pedir).

## Anti-objetivos (seria fracasso mesmo funcionando)

- Regras duplicadas no cliente e no servidor que divergem: todas ficam em `@buraco/engine`.
- O cliente conhecer cartas que não são dele: mãos alheias, ordem do monte e conteúdo dos mortos.
- Jogadas ilegais aceitas por falha de validação (baixar jogo inválido, pegar o lixo sem poder usá-lo, bater sem requisitos).
- Animações que travam a jogada ou deixam a tela inconsistente com o estado.
- Copiar do truco código que só faz sentido no truco (apostas, vira, manilha) e arrastar isso para o Buraco.

## Restrições

- TypeScript, Phaser, socket.io, monorepo npm com pacotes `engine`, `client`, `protocol`
  e `server`, igual ao truco (o motor é TS puro, sem DOM nem Node).
- Rede de desenvolvimento limitada: dependências vêm de registries públicos.
- Cliente estático (GitHub Pages) e servidor em hospedagem separada (Render, plano gratuito
  que pode dormir): igual ao truco, na fase 2.
- Navegador só toca áudio depois do primeiro clique (já resolvido no truco).
- Tela lógica 1280x720, escalada pelo navegador (como no truco). A mão do jogador chega a
  ~20 cartas: a mão precisa caber em leque.

## Abordagens consideradas

- **A. Repositório do buraco independente, copiando do truco o que serve (escolhida pelo autor).**
  Trade-off: correções de infraestrutura precisam ser repetidas nos dois repositórios;
  o truco no ar não é tocado.
- B. Extrair pacote compartilhado (cartas, áudio, servidor de salas) para os dois jogos.
  Recusada por ora: mexe no truco e exige publicar o pacote antes de ver o primeiro
  Buraco. Pode ser feita depois que existirem dois jogos funcionando.
- C. Buraco dentro do repositório do truco. Recusada: descarta o repositório `buraco`
  e mistura os deploys.

Fases (decisão minha, igual ao truco): 1 local com bots; 2 sala privada por código;
3 pareamento com desconhecidos. Este documento detalha a **fase 1** e deixa o motor e o
protocolo prontos para a fase 2, que terá o próprio documento de design.

## Regras (decisão do autor: "as mais comuns"; detalhes marcados *[minha escolha]*)

**Baralho e distribuição**
- 2 baralhos de 52 cartas, sem coringas de baralho: 104 cartas. O **2 é o coringa**.
- 4 jogadores, duplas nos assentos 0 e 2 contra 1 e 3. Cada um recebe 11 cartas, formam-se
  2 mortos de 11 cartas (viradas para baixo) e o resto (38 cartas) é o monte.
  Não se vira carta para o lixo na abertura: o lixo começa vazio. O print confere:
  104 − 44 − 22 − 1 carta comprada = 37 no monte, com 12 cartas na mão do jogador da vez.
- Quem abre a primeira mão é o assento 0; o carteador gira a cada mão (jogo).
  *[minha escolha, igual ao truco]*

**A vez**
1. Comprar 1 carta do monte **ou** pegar o lixo inteiro.
2. Baixar jogos (opcional, quantos quiser).
3. Descartar 1 carta no lixo. Quem fica sem cartas (ver Morto e Bater) segue as regras abaixo.

**Jogos**
- **Trinca:** 3 ou mais cartas do mesmo valor (naipes livres, podem repetir naipe,
  pois há dois baralhos).
- **Sequência:** 3 ou mais cartas seguidas do mesmo naipe. O ás vale 1 (A-2-3) ou vem depois
  do K (Q-K-A); não existe K-A-2.
- Cada jogo tem no máximo **1 coringa**. O 2 do naipe da sequência, na sua posição natural,
  é carta natural e não conta como coringa. *[minha escolha]*
- Exceção: uma trinca só de 2 (por exemplo 2♥ 2♠ 2♣) é permitida e conta como jogo limpo,
  pois nenhum 2 ali faz papel de coringa; com 7 ou mais, é buraco limpo. *[minha escolha]*
- Os jogos pertencem à dupla: qualquer um da dupla pode acrescentar cartas a qualquer
  jogo da dupla. Não se acrescenta a jogos do adversário.
- Dois jogos iguais na mesa são permitidos (dois baralhos).

**Buraco (canastra)** = jogo com 7 ou mais cartas.
- Limpa (sem coringa): 200. Suja (com coringa): 100. Real (sequência limpa do A ao A,
  14 cartas: A-2-...-K-A): 500, no lugar dos 200. *[minha escolha para o "real"; varia entre mesas]*
- Um jogo com 7 cartas fica "fechado" na tela com a carta de cima virada; continua aceitando
  cartas, e a classificação suja/limpa é recalculada a cada mudança.

**Lixo (fechado, decisão do autor)**
- Só pode pegar o lixo quem consegue usar a carta do topo na mesma vez: ou formando
  jogo novo com ao menos 2 cartas da mão, ou acrescentando-a a um jogo da dupla.
  Pegando, leva o lixo inteiro para a mão.
- Se a carta do topo é um 2 (coringa), não se pode pegar o lixo. *[minha escolha]*
- Quem comprou do monte não pode mais pegar o lixo naquela vez. O lixo todo é público
  (todos veem todas as cartas); a tela mostra o topo e a quantidade.

**Morto**
- Cada dupla tem direito a um morto. Quando alguém da dupla fica sem cartas na mão e a
  dupla ainda não pegou o morto, esse jogador pega o morto imediatamente e continua:
  se zerou a mão baixando jogos, ele pega o morto e ainda descarta; se zerou ao
  descartar, o morto vira a mão dele para a próxima vez. Os dois mortos são separados por
  dupla (o primeiro que alguém precisa, vai para a dupla dele; o outro fica com a adversária).
  *[minha escolha de detalhe]*
- Dupla que não pegou o morto até o fim da mão perde 100 pontos.

**Bater (encerrar a mão)**
- Exige: a dupla já ter pegado o morto e ter pelo menos 1 buraco (limpo ou sujo)
  *[minha escolha; algumas mesas exigem limpo]*. Pode bater descartando a última carta
  ou baixando tudo sem descartar.
- A mão também acaba (sem bônus de batida) se o monte acabar e o jogador da vez não puder comprar.
  *[minha escolha]*

**Pontuação**
- Valor das cartas baixadas: ás 15, 2 (coringa) 20, 3 a 7 valem 5, 8 a K valem 10.
- Pontos da dupla na mão = soma das cartas em seus jogos + bônus dos buracos
  + 100 se bateu − soma das cartas que ficaram nas mãos de seus jogadores
  − 100 se não pegou o morto.
- A partida termina quando uma dupla passa de **3000** (*decisão do autor, "padrão"*); vence
  quem tem mais pontos. Empate: joga-se mais uma mão.

## Arquitetura

- `packages/engine`: TS puro. Estado da mão, ações (`draw`, `takeDiscard`, `meld`,
  `extend`, `discard`, `finish`...), validação, pontuação, bots e visão filtrada por assento.
  Recebe uma ação e devolve novo estado + eventos para a tela animar, como no truco.
  A visão do jogador traz: a própria mão, contagem das mãos alheias, contagem do monte,
  lixo inteiro, jogos de todas as duplas, status dos mortos (contagem), placar. Nunca a ordem
  do monte nem o conteúdo dos mortos. Eventos de compra do monte escondem a carta para quem
  não comprou.
- `packages/client`: Vite + Phaser. Cenas Boot, Menu, Table, End. Consome eventos por uma
  interface `GameTransport` (local agora, rede na fase 2). Entrada por seleção
  (clicar/tocar cartas e depois botões "Baixar jogo", "Acrescentar", "Descartar"),
  porque funciona em toque; arrastar pode vir como bônus. *[minha escolha]*
- `packages/protocol` e `packages/server`: criados na fase 2, partindo dos do truco.
  O motor já nasce com `viewFor`/`filterEvent` para isso.
- Copiado do truco (e adaptado): `BootScene` (desenho de verso/sombra, estendido para
  52 cartas), `animations.ts` (tweens, `DURATIONS`, `zeroDurations`), `layout.ts`,
  `eventQueue`, `sfx`, `SoundToggle`, `SeatBadge`, `Banner`, `HelpPanel`, `MenuScene`/`EndScene`,
  parâmetros de URL (`seed`, `fast`, `autostart`) e scripts de verificação com Playwright.
  Os 2 sons `card-deal.mp3` e `card-play.mp3` vêm junto.
- Mesa (resumo, a ser refinado com mockups): o jogador embaixo com a mão em leque;
  parceiro em cima; adversários nas laterais (como no print). Entre eles, no centro: monte
  (com contador), lixo, e os dois mortos (viradas para baixo, rotacionados). Os jogos baixados
  da dupla do jogador ficam acima da mão; os da dupla adversária, perto do topo, em fileiras
  de cartas sobrepostas, uma fileira por jogo.
- Testes: motor com cobertura forte (jogos válidos e inválidos, lixo, morto, bater, pontuação,
  fim do monte, visão sem vazamento); cliente por testes de lógica e capturas Playwright.

## Deixado ao construtor

Nomes de arquivos, curva e duração das animações, algoritmo dos bots (heurístico simples:
compra, baixa jogos óbvios, evita descartar o que ajuda o adversário), formato exato dos eventos,
leiaute fino da mesa, texto da ajuda, tela de menu, tempo de vez, mensagens de erro.

## Perguntas em aberto

- Nenhuma que bloqueie a fase 1. As regras marcadas *[minha escolha]* devem ser conferidas
  pelo autor na leitura, em especial o "real" (A a A, 500) e a exigência de buraco para bater.
