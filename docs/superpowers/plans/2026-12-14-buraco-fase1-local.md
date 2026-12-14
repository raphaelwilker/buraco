# Buraco Fase 1 (local) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Buraco 2x2 jogável no navegador (você + parceiro bot contra 2 bots), com motor puro pronto para o servidor da fase 2.

**Architecture:** Monorepo npm igual ao do truco: `@buraco/engine` (TS puro: regras, pontuação, bots, visão filtrada por assento) e `@buraco/client` (Vite + Phaser, animação por fila de eventos, `GameTransport` local). O cliente nunca lê o estado do motor, só `PlayerView` + eventos filtrados. Infraestrutura e visuais são copiados do truco e adaptados.

**Tech Stack:** TypeScript 5.6, Vitest 2, Vite 8, Phaser 3.90, Playwright (só scripts de verificação).

**Spec:** `docs/superpowers/specs/2026-12-14-buraco-design.md`. Fonte dos arquivos a copiar: repositório `raphaelwilker/truco`, commit `eaddaf1` (branch `master`), clonado em um diretório de rascunho, referido abaixo como `$TRUCO`.

## Global Constraints

- 2 baralhos de 52 cartas, **104 cartas**, sem coringas de baralho; o **2 é o coringa**, no máximo 1 coringa por jogo; o 2 do naipe da sequência, na posição natural, é carta natural.
- 4 jogadores, duplas nos assentos 0 e 2 contra 1 e 3. **11 cartas** por jogador, **2 mortos de 11**, monte de 38; o lixo começa **vazio** (sem carta virada na abertura).
- Assento 0 abre a primeira mão; o carteador gira a cada mão (dealer da mão 1 = assento 3).
- Vez: comprar do monte **ou** pegar o lixo; baixar; descartar. **Lixo fechado**: só se pega usando a carta do topo na mesma jogada (jogo novo com ao menos 2 cartas da mão, ou acréscimo a jogo da dupla); topo 2 não se pega.
- Buraco = jogo com 7+ cartas: limpo 200, sujo 100, real (sequência limpa A-2-...-K-A, 14 cartas) 500 no lugar dos 200.
- Valores: ás 15, 2 vale 20, 3 a 7 valem 5, 8 a K valem 10. Bater +100. Dupla sem morto no fim da mão −100. Cartas que sobram nas mãos descontam.
- Bater exige morto já pego e ≥1 buraco (limpo ou sujo). Partida até **3000** (>= 3000 e maior que a outra; empate continua).
- Tela lógica 1280x720, Phaser `Scale.FIT`. Mão do jogador chega a 60 cartas e tem que caber em 1280 px.
- Sem música: copiar só `card-deal.mp3` e `card-play.mp3`. Textos de interface em pt-BR; código e comentários curtos em inglês, como no truco.
- Fase 1 não tem `protocol`, `server` nem LobbyScene. `GameUpdate` fica em `packages/client/src/transport.ts`.

## Review Focus

- **Cartas duplicadas (dois 7♥):** descartar/baixar/remover uma deve tirar só uma cópia, e sprites do cliente não podem se fundir. Por isso `Card.id` (0 a 103). Testes nas Tasks 2, 5 e 10.
- **Esvaziar a mão sem deadlock:** jogada que deixa 0 cartas só é legal com morto disponível ou com bater possível; sem isso, restar ≥2 cartas, para sempre haver descarte legal. Task 6.
- **Lixo atômico:** pegar o lixo e usar o topo é uma ação só; se o uso é inválido nada muda. Inclui mão de 2 cartas pegando lixo de 1 e baixando tudo. Task 5.
- **Mão enorme (60 cartas) após pegar o lixo:** o leque não pode sair dos 1280 px nem sobrepor demais. Task 11.
- **Monte acabando no meio da vez:** comprar a última carta é normal; quem não puder comprar nem pegar o lixo encerra a mão sem bônus. Task 6.

---

### Task 1: Esqueleto do monorepo e cópia da infraestrutura

**Files:**
- Create: `package.json` (name `buraco`, workspaces `packages/*`, devDependencies typescript ^5.6.0 e vitest ^2.1.0), `tsconfig.base.json`, `.gitignore` (como o do truco), `README.md`, `.github/workflows/deploy.yml`
- Create: `packages/engine/{package.json,tsconfig.json,vitest.config.ts}` (nome `@buraco/engine`, `main`/`types` = `src/index.ts`, script `test` = `vitest run --passWithNoTests`)
- Create: `packages/client/{package.json,tsconfig.json,vite.config.ts,index.html}` (nome `@buraco/client`; título "Buraco")
- Copy (de `$TRUCO/packages/client/src`, depois renomear/adaptar nas tasks de cliente): `eventQueue.ts`, `session.ts`, `ui/{animations,Banner,sfx,SoundToggle,text,bigButton,HelpPanel,SeatBadge,DeckPile}.ts` e `assets/audio/card-{deal,play}.mp3`; **não** copiar `MusicPlayer.ts`, `tension.ts` nem as músicas. Adaptar já nesta task o `sfx.ts` copiado: só `SfxKey = 'cardDeal'|'cardPlay'`, sem `MusicKey` e sem os imports das músicas; copiar também `$TRUCO/packages/client/test/eventQueue.test.ts`

**Interfaces:**
- Produces: workspaces `@buraco/engine` e `@buraco/client`; `npm test --workspaces` roda sem erro; `npm run build -w @buraco/client` ainda não precisa passar.

- [ ] **Step 1: Clonar e copiar.** `git clone https://github.com/raphaelwilker/truco $SCRATCH/truco && git -C $SCRATCH/truco checkout eaddaf1`. Copiar os arquivos acima para o mesmo caminho relativo em `packages/client/...`.
- [ ] **Step 2: Escrever os manifestos** como os do truco, trocando `@truco/*` por `@buraco/*`. `vite.config.ts`: `optimizeDeps.exclude: ['@buraco/engine']`, `base: './'`. O cliente depende de `@buraco/engine`, `phaser` e `vite`; **sem** `socket.io-client` nem `@buraco/protocol`.
- [ ] **Step 3: `deploy.yml`** = o do truco **sem** o passo "Conferir SERVER_URL" e sem `VITE_SERVER_URL`; mantém `npm ci`, `npm test --workspaces`, build do cliente, upload e deploy no Pages, branch `master`.
- [ ] **Step 4: `README.md`** curto: como rodar (`npm install`, `npm run dev -w @buraco/client`, `npm test --workspaces`), parâmetros de URL (`seed`, `fast`, `autostart`), roadmap das 3 fases.
- [ ] **Step 5: NÃO copiar** `package-lock.json` (gerar com `npm install`), `network/`, `LobbyScene`, `MenuScene`/`EndScene`/`TableScene` ainda (têm código de truco: serão reescritos).
- [ ] **Step 6: Verificar.** Run: `npm install && npm test --workspaces` · Expected: instala, o teste de `eventQueue` do cliente passa, o do motor sai com 0 testes sem erro.
- [ ] **Step 7: Commit** `chore: esqueleto do monorepo e infraestrutura copiada do truco`.

---

### Task 2: Cartas, baralho de 104 e embaralhador

**Files:**
- Create: `packages/engine/src/{types.ts,rng.ts,shuffler.ts,cards.ts,index.ts}`
- Create: `packages/engine/test/{helpers.ts,cards.test.ts}`
- Copy: `rng.ts` e `shuffler.ts` do truco sem mudanças (trocar o import de tipos)

**Interfaces:**
- Produces (em `types.ts`): `Suit = 'clubs'|'hearts'|'spades'|'diamonds'`; `Rank = 'A'|'2'|'3'|'4'|'5'|'6'|'7'|'8'|'9'|'10'|'J'|'Q'|'K'`; `Card { id: number; rank: Rank; suit: Suit }` (`id` 0..103); `Seat = 0|1|2|3`; `Team = 0|1`; `Rng`, `Shuffler` (como no truco).
- Produces (em `cards.ts`): `RANKS: readonly Rank[]` (A,2..10,J,Q,K), `SUITS: readonly Suit[]` (clubs, hearts, spades, diamonds), `createDeck(): Card[]` (ordem fixa, **não embaralhada**: `id = copy*52 + suitIndex*13 + rankIndex`), `teamOf(seat): Team` (`seat % 2`), `partnerOf`, `cardPoints(card): number`, `sameId(a,b)`.
- Produces (em `test/helpers.ts`): `parse(spec: string): Card[]`, onde cada token é `<rank><H|S|D|C>` com `'` no fim para a segunda cópia (`'7H 7H\''` = os dois 7♥), usando `createDeck()` para obter os ids; `ids(cards): number[]`.

- [ ] **Step 1: Testes** em `cards.test.ts`: `createDeck()` tem 104 cartas com ids 0..103 únicos; cada par rank+suit aparece exatamente 2 vezes; `parse('7H 7H\'')` devolve 2 cartas com ids diferentes e mesmo rank/suit; `cardPoints` = A 15, '2' 20, '3'..'7' 5, '8','9','10','J','Q','K' 10; `seededShuffler(1)(createDeck())` é permutação (mesmos ids) e igual com a mesma seed.
- [ ] **Step 2: Rodar:** `npm test -w @buraco/engine` · Expected: FAIL (módulos inexistentes).
- [ ] **Step 3: Implementar** os arquivos acima. O `id` vem da posição no baralho **antes** de embaralhar, para não vazar nada.
- [ ] **Step 4: Rodar:** Expected: PASS.
- [ ] **Step 5: Commit** `engine: cartas com id, baralho de 104 e embaralhador`.

---

### Task 3: Resolver jogos (trinca e sequência, coringa 2) e classificar buraco

**Files:**
- Create: `packages/engine/src/meld.ts`, `packages/engine/test/meld.test.ts`

**Interfaces:**
- Consumes: `Card`, `parse` (Task 2).
- Produces: `Meld { id: number; team: Team; kind: 'run'|'set'; cards: Card[]; wildId: number|null; canastra: 'clean'|'dirty'|'real'|null }` e `ResolvedMeld = Omit<Meld,'id'|'team'>`. `resolveMeld(cards: readonly Card[]): ResolvedMeld | null` (função pura, **reavalia o jogo inteiro do zero**: serve para jogo novo e para acréscimo, `resolveMeld([...meld.cards, ...added])`). Em sequência, `cards` sai ordenado do menor para o maior, com o coringa na posição que ocupa; `wildId` é o id do coringa usado (ou `null`); `canastra` é `null` com menos de 7 cartas.

Regras que o resolvedor decide (minhas escolhas, marcadas no design): sequência é do mesmo naipe, posições A=1 ou A=14 (duas cópias de A no mesmo naipe podem ocupar 1 e 14), nunca K-A-2; o coringa preenche exatamente uma lacuna ou estende uma ponta; **trinca de 2s é válida e limpa** (todos naturais); um 2 do naipe da sequência entra como natural na posição 2 quando isso for possível, senão vira coringa; trinca aceita no máximo 1 coringa (2 de qualquer naipe), nunca 2 coringas; `real` = sequência sem coringa com 14 cartas A..A.

- [ ] **Step 1: Testes** (tabela, cada linha é `parse(entrada)` → resultado). Válidos: `'3H 4H 5H'` run limpo; `'AH 2H 3H'` run limpo; `'2H 3H 4H'` run limpo, `wildId` null; `'2S 3H 4H'` run sujo, `wildId` = id do 2♠; `'2H 2S 3H 4H'` run sujo (2♥ natural, 2♠ coringa); `'KH AH 2S'` run sujo (2♠ no lugar da Q); `'QH KH AH 2H'` run sujo de 4 cartas (2♥ é coringa no lugar do J, pois natural daria K-A-2); `'3H 4H 2S 6H'` run sujo (coringa no 5); `'7H 7S 7D'` set limpo; `'7H 7S 2C'` set sujo; `'2H 2S 2C'` set limpo; `'7H 7H\' 7S'` set limpo (cópias). `'AH 2H 3H 4H 5H 6H 7H'` → `canastra:'clean'`; trocando `2H` por `2S` → `'dirty'`; as 14 cartas `AH 2H ... KH AH'` → `'real'`; `'7H 7S 7D 7C 7H\' 7S\' 7D\''` (7 cartas) → set `'clean'`. Inválidos (`null`): `'3H 3S'` (2 cartas); `'3H 3S 4H'`; `'3H 4H 6H'` (lacuna sem coringa); `'3H 2S 2C'` (dois coringas); `'7H 7S 2C 2D'`; `'7H 7S 8D'`; `'KH AH 2H 3H'` (volta K-A-2); `'3H 4S 5H'` (naipes). Acréscimo: `resolveMeld([...'3H 4H 5H', ...'6H'])` válido; `'3H 4H 5H' + '7H'` → `null`.
- [ ] **Step 2: Rodar:** `npm test -w @buraco/engine -- meld` · Expected: FAIL.
- [ ] **Step 3: Implementar `resolveMeld`** em `meld.ts`. Abordagem: se todos os 2 e naturais de mesmo valor formam trinca, tentar trinca; senão tentar sequência para cada naipe candidato, testando as duas leituras do ás e as leituras do 2 natural/coringa; escolher a primeira válida preferindo a que **não** usa coringa.
- [ ] **Step 4: Rodar:** Expected: PASS.
- [ ] **Step 5: Commit** `engine: resolveMeld e classificação de buraco`.

---

### Task 4: Pontuação da mão

**Files:**
- Create: `packages/engine/src/scoring.ts`, `packages/engine/test/scoring.test.ts`

**Interfaces:**
- Consumes: `Meld`, `cardPoints`, `teamOf`.
- Produces: `HandScore { cards: number; canastras: number; bater: number; hands: number; morto: number; total: number }` e `scoreHand(melds: readonly Meld[], hands: readonly (readonly Card[])[], mortoTaken: readonly [boolean, boolean], bateTeam: Team | null): [HandScore, HandScore]`. `hands` e `canastras` seguem a Global Constraints: `hands` e `morto` entram **negativos** no breakdown; `total` é a soma de todos os campos. Também `teamHasCanastra(melds, team): boolean` (qualquer `canastra !== null`).

- [ ] **Step 1: Teste:** dupla 0 com um jogo `parse('AH 2H 3H 4H 5H 6H 7H')` (canastra limpa), bateu, morto pego, mãos vazias → `{cards:60, canastras:200, bater:100, hands:0, morto:0, total:360}`. Dupla 1 com jogo `parse('8H 9H 10H')`, mãos restantes `parse('KS 5D')` (assentos 1 e 3), sem morto → `{cards:30, canastras:0, bater:0, hands:-15, morto:-100, total:-85}`. Canastra real vale 500 (e não 200+500). Jogo sujo vale 100. Sem `bateTeam` (stockOut) ninguém ganha 100.
- [ ] **Step 2: Rodar** Expected: FAIL. **Step 3:** implementar. **Step 4:** PASS.
- [ ] **Step 5: Commit** `engine: pontuação da mão`.

---

### Task 5: Mão: distribuição, compra, descarte, baixar, acrescentar e pegar o lixo

**Files:**
- Create: `packages/engine/src/hand.ts`, `packages/engine/src/validate.ts`, `packages/engine/test/{hand.test.ts,discardTake.test.ts}`; ampliar `test/helpers.ts` com `makeHand(partial: Partial<HandState>): HandState` (estado explícito para testes; mãos listadas por `parse`).
- Modify: `types.ts` (tipos abaixo), `index.ts`

**Interfaces:**
- Consumes: Tasks 2, 3.
- Produces (em `types.ts`):
  - `PlayerAction = {type:'draw';seat} | {type:'takeDiscard';seat;use:{newMeld:number[]}|{extendMeld:number}} | {type:'meld';seat;cardIds:number[]} | {type:'extend';seat;meldId:number;cardIds:number[]} | {type:'discard';seat;cardId:number}`; `Action = PlayerAction | {type:'nextHand'}`.
  - `HandState { dealer: Seat; turn: Seat; stage: 'draw'|'play'; hands: Card[][]; stock: Card[]; discard: Card[] /*topo = último*/; mortos: Card[][] /*pilhas ainda na mesa*/; mortoTaken: [boolean,boolean]; melds: Meld[]; nextMeldId: number; result: HandResult | null }`; `HandResult { reason: 'bater'|'stockOut'; seat: Seat | null; scores: [HandScore, HandScore] }`.
  - `GameEvent` (união) com: `handStarted {dealer; turn; hands:(Card[]|null)[]; scores:[number,number]}`, `drew {seat; card: Card|null}`, `discardTaken {seat; cards: Card[]}`, `melded {seat; meld: Meld}`, `extended {seat; meld: Meld; added: Card[]}`, `discarded {seat; card: Card}`, `mortoTaken {seat; cards: Card[]|null}`, `handEnded {result: HandResult; scores:[number,number]}`, `matchEnded {winner: Team}`.
- Produces (funções): `dealHand(dealer: Seat, shuffler: Shuffler): HandState` (cada mão 11, 2 mortos de 11, monte 38, lixo vazio, `turn = (dealer+1)%4`, `stage:'draw'`); `validateAction(state: HandState, seat: Seat, action: PlayerAction): {ok:true} | {ok:false; reason: string}`; `applyAction(state: HandState, action: PlayerAction): {state: HandState; events: GameEvent[]}` (não muta o argumento; assume ação válida e lança `Error` se não for); `canTakeDiscard(state: HandState, seat: Seat): boolean` (topo ≠ 2 e o topo se usa: acrescenta a jogo da dupla, ou forma jogo com 2 cartas da mão, testando todos os pares).

Regras desta task (as de esvaziar a mão e de fim ficam na Task 6): `draw` só no estágio `draw` e com monte não vazio; `takeDiscard` só no estágio `draw`; ambos mudam o estágio para `play`. `meld`: ≥3 cartas da mão do assento e `resolveMeld` válido; `extend`: jogo da **própria dupla** (do parceiro vale) e `resolveMeld([...meld.cards, ...added])` válido; `discard`: estágio `play`, termina a vez (`turn = (turn+1)%4`, `stage:'draw'`). Todas as buscas de carta usam `id`.

- [ ] **Step 1: Testes** `hand.test.ts`: `dealHand(3, seededShuffler(1))` → 4 mãos de 11, 2 mortos de 11, monte 38, lixo `[]`, `turn` 0, 104 ids únicos somados; `draw` fora da vez/estágio refuse com `reason`; `draw` move o topo do monte à mão e `stage:'play'` (evento `drew` com a carta); `discard` com mão `parse("7H 7H' 4S")` e `cardId` do primeiro 7♥ deixa o outro 7♥ na mão; `meld` com carta que não é da mão, com ids repetidos ou jogo inválido → refused e estado igual; `extend` em jogo do adversário refused, em jogo do parceiro aceito, acréscimo inválido refused. Use `makeHand` com `stage:'play'`.
- [ ] **Step 2: Testes** `discardTake.test.ts` (lixo): mão `parse('7H 8H 4S')`, lixo `parse('KD 9H')` (topo 9♥), `newMeld:[ids 7H,8H]` → jogo run 7-8-9, mão `parse('4S KD')`, lixo vazio, eventos `discardTaken` (com as 2 cartas) e `melded`, `stage:'play'`; `extendMeld` com jogo da dupla `parse('6H 7H 8H')` e topo `9H` aceito; topo `2D` → `canTakeDiscard` falso e `takeDiscard` refused; `newMeld` que não forma jogo com o topo → refused e **estado deep-equal ao anterior** (atomicidade); `takeDiscard` no estágio `play` refused; lixo vazio refused; `canTakeDiscard` verdadeiro/falso para: topo `9H` com mão `8H 7H` (true), com mão `8H 4S` (false).
- [ ] **Step 3: Rodar** `npm test -w @buraco/engine` · Expected: FAIL.
- [ ] **Step 4: Implementar** `dealHand`, `validateAction`, `applyAction`, `canTakeDiscard`. Cada ação gera os eventos listados; `takeDiscard` é um único passo (valida o uso do topo antes de mexer em qualquer coisa).
- [ ] **Step 5: Rodar:** Expected: PASS.
- [ ] **Step 6: Commit** `engine: mão com compra, descarte, jogos e lixo fechado atômico`.

---

### Task 6: Esvaziar a mão, morto, bater e fim por monte vazio

**Files:**
- Modify: `packages/engine/src/{hand.ts,validate.ts}`
- Create: `packages/engine/test/{emptyHand.test.ts,handEnd.test.ts}`

**Interfaces:**
- Consumes: `scoreHand`, `teamHasCanastra` (Task 4), Task 5.
- Produces: `canEmptyHand(state, team, meldsAfter): boolean` = `!state.mortoTaken[team] || teamHasCanastra(meldsAfter, team)`; a regra vale dentro de `validateAction`, em duas formas: para `meld`, `extend` e `takeDiscard`, após a ação com `k` cartas na mão a ação é legal se `canEmptyHand` **ou** `k ≥ 2`; para `discard`, é legal se `k ≥ 1` **ou** `canEmptyHand` (descartar de uma mão de 2 cartas, deixando 1, é sempre permitido: na vez seguinte ela compra).

Regra: sendo `k` o número de cartas que restam na mão de quem jogou depois da ação, `meld`/`extend`/`takeDiscard` são legais se `canEmptyHand` **ou** `k ≥ 2` (assim sempre existe descarte legal e não há deadlock); `discard` é legal se `k ≥ 1` **ou** `canEmptyHand`. Esvaziar (k=0) com `canEmptyHand`: se a dupla ainda não pegou o morto, o jogador pega a primeira pilha de `mortos` (evento `mortoTaken`, `cards` só para quem pegou) e continua: após `meld`/`extend`/`takeDiscard` segue no estágio `play` com a mão = morto; após `discard` a vez passa e a mão dele passa a ser o morto. Se o morto já foi pego e há buraco, é **bater**: `result` com `reason:'bater'`, `scores = scoreHand(..., bateTeam)` e evento `handEnded`. Fim por monte: depois de um `discard` que passa a vez, se `stock` está vazio e `canTakeDiscard(next)` é falso, a mão acaba com `reason:'stockOut'`, `seat:null`, sem bônus de bater. Comprar a última carta do monte é normal.

- [ ] **Step 1: Testes** `emptyHand.test.ts` (todos com `makeHand`): (a) mão de 1 carta, morto da dupla **não** pego: `discard` aceito, `mortoTaken[team]` vira true, `mortos` perde uma pilha, a vez passa e a mão do jogador tem 11 cartas; (b) mão de 1 carta, morto pego, sem buraco: `discard` refused; (c) mesma mão com a dupla tendo `parse('AH 2H 3H 4H 5H 6H 7H')` baixado: `discard` aceito e `result.reason === 'bater'`, `result.seat` = quem bateu, `scores[team].bater === 100`; (d) mão `parse('5H 6H 7H')`, morto não pego: `meld` das 3 → morto pego, mesmo jogador, `stage:'play'`, mão com 11 cartas; (e) mão `parse('5H 6H 7H')`, morto pego e buraco existente: `meld` das 3 bate sem descartar; (f) mão `parse('5H 6H 7H')`, morto pego, **sem** buraco: `meld` das 3 refused (k=0) e `meld` de 2 cartas impossível; mão `parse('5H 6H 7H 9S')`, morto pego, sem buraco: `meld` de 3 deixa k=1 → refused; (g) caso ardiloso: mão `parse('4H 5H')`, lixo `parse('6H')`, morto pego, sem buraco → `takeDiscard` com `newMeld:[4H,5H]` refused; com morto **não** pego → aceito, pega o morto e continua em `play`; (h) `extend` que esvazia a mão sem buraco e morto pego → refused.
- [ ] **Step 2: Testes** `handEnd.test.ts`: `stock:[]`, após `discard` do assento 0 o assento 1 tem mão `parse('4S 9D')` e lixo cujo topo é `parse('KC')` sem jogo possível → `handEnded` com `reason:'stockOut'` e sem +100 para ninguém; mesma situação mas o assento 1 pode usar o topo → a mão continua e `validateAction(draw)` é refused (monte vazio) mas `takeDiscard` aceito; `draw` da última carta do monte deixa `stock.length === 0` e a vez continua.
- [ ] **Step 3: Rodar:** Expected: FAIL. **Step 4:** implementar em `hand.ts`/`validate.ts`. **Step 5:** PASS.
- [ ] **Step 6: Commit** `engine: regra de esvaziar a mão, morto, batida e fim por monte`.

---

### Task 7: Partida (3000 pontos), reduce e `nextHand`

**Files:**
- Create: `packages/engine/src/match.ts`, `packages/engine/test/match.test.ts`

**Interfaces:**
- Consumes: Tasks 2 a 6.
- Produces: `MatchState { seed: number; target: number; handNumber: number; scores: [number, number]; dealer: Seat; phase: 'inHand'|'handOver'|'matchOver'; hand: HandState; winner: Team | null }`; `createMatch(opts: {seed: number; target?: number; initialScores?: [number,number]; shuffler?: Shuffler}): {state: MatchState; events: GameEvent[]}` (padrão `target` 3000, `seededShuffler(seed + handNumber)`, dealer da mão 1 = 3); `reduce(state: MatchState, action: Action): {state: MatchState; events: GameEvent[]}` (ação inválida lança `IllegalActionError`; `nextHand` só em `handOver`); `isLegal(state: MatchState, action: PlayerAction): boolean` (usa `validateAction` com o `seat` da ação e exige `phase==='inHand'`).

- [ ] **Step 1: Testes:** `createMatch({seed:7})` → `phase:'inHand'`, `handNumber:1`, `dealer:3`, `hand.turn:0`, evento `handStarted` com a mão do assento 0 aberta e `null` nos outros; mesma seed, mesma distribuição; ao terminar uma mão (usar estado de `makeHand` quase terminado) os `scores` somam o `total` de cada dupla, `phase:'handOver'`; `nextHand` leva ao dealer 0, `turn` 1, `handNumber` 2; placar 2950 x 100 + mão de +200 → `phase:'matchOver'`, `winner:0`, evento `matchEnded`; placar 2950 x 3000 e mão que deixa 3100 x 3000 → vence 0; empate em 3000 x 3000 depois da mão → `phase:'handOver'` (continua); `nextHand` fora de `handOver` lança.
- [ ] **Step 2: Rodar** FAIL; **Step 3:** implementar; **Step 4:** PASS.
- [ ] **Step 5: Commit** `engine: partida até 3000 e reduce`.

---

### Task 8: Visão por assento e filtro de eventos

**Files:**
- Create: `packages/engine/src/view.ts`, `packages/engine/test/view.test.ts`

**Interfaces:**
- Consumes: `MatchState`, `GameEvent`.
- Produces: `PlayerView { seat: Seat; phase: MatchState['phase']; scores: [number,number]; turn: Seat | null; stage: 'draw'|'play'; hand: Card[]; handSizes: number[]; stockCount: number; discard: Card[]; melds: Meld[]; mortoPiles: number; mortoTaken: [boolean,boolean]; canTakeDiscard: boolean; lastResult: HandResult | null; winner: Team | null }`; `viewFor(state: MatchState, seat: Seat): PlayerView`; `filterEvent(event: GameEvent, seat: Seat): GameEvent` (esconde `drew.card` e `mortoTaken.cards` de quem não é o `seat`, e as mãos alheias de `handStarted`). `turn` é `null` fora de `inHand`. Sem `legal[]` (as ações possíveis são infinitas). Em vez disso o motor exporta `isLegalForView(view: PlayerView, action: PlayerAction): boolean`, que monta um `HandState` parcial só com o que a visão tem (a mão do assento, `discard`, `melds`, `stage`, `mortoTaken`, `stockCount` cartas de enchimento no monte) e chama `validateAction`; o cliente usa só essa função e `resolveMeld`.

- [ ] **Step 1: Testes:** `JSON.stringify(viewFor(state, 0))` não contém nenhum `id` das mãos dos assentos 1 a 3, do monte nem dos mortos (verificar por ids); `handSizes` = `[11,11,11,11]`; `filterEvent(drew do assento 1, 0).card === null` e `filterEvent(drew do assento 0, 0).card` presente; `mortoTaken` idem; `discardTaken`, `melded`, `discarded` passam intactos (públicos); `canTakeDiscard` bate com `canTakeDiscard()` da Task 5; `isLegalForView` concorda com `isLegal(state, action)` para 100 ações sorteadas (legais e ilegais) de uma mão de bots.
- [ ] **Step 2: Rodar** FAIL; **Step 3:** implementar; **Step 4:** PASS.
- [ ] **Step 5: Commit** `engine: viewFor e filterEvent sem vazamento`.

---

### Task 9: Bots e simulação completa (garantia anti-deadlock)

**Files:**
- Create: `packages/engine/src/bot.ts`, `packages/engine/test/{bot.test.ts,playout.test.ts}`

**Interfaces:**
- Consumes: `validateAction`, `resolveMeld`, `canTakeDiscard`.
- Produces: `chooseAction(state: HandState, seat: Seat, rng: Rng): PlayerAction` (sempre devolve uma ação para a qual `validateAction` é `ok`).

Heurística (o resto fica com quem implementa): estágio `draw`: pega o lixo só se o topo se usa e o lixo tem ≤ 4 cartas, senão compra; estágio `play`: baixa/acrescenta jogos óbvios com a procura gulosa que mantenha a regra de `k ≥ 2` (ou `canEmptyHand`), depois descarta a carta de menor valor que não forme par com a mão. Nunca devolve uma ação inválida; se não houver nada melhor, descarta qualquer carta legal.

- [ ] **Step 1: Teste** `bot.test.ts`: para 50 seeds e estados parados em cada estágio, `validateAction(state, seat, chooseAction(...)).ok === true`.
- [ ] **Step 2: Teste** `playout.test.ts`: para 200 seeds, uma mão inteira com bots nos 4 assentos, aplicando `applyAction`. **Depois de cada ação** conferir: (1) conservação: mãos + monte + lixo + mortos + cartas dos jogos = 104 ids únicos; (2) quem está de vez tem ao menos uma ação legal (a ação do bot é aceita); (3) a mão termina em no máximo 1500 ações. Mais 20 partidas completas (`createMatch`/`reduce` até `matchOver`) em no máximo 300 mãos cada.
- [ ] **Step 3: Rodar** FAIL; **Step 4:** implementar `chooseAction` e ajustar até o playout passar; se aparecer deadlock, corrigir a **regra** na Task 6 com um teste novo lá, não no bot.
- [ ] **Step 5: Rodar** `npm test -w @buraco/engine` · Expected: tudo PASS.
- [ ] **Step 6: Commit** `engine: bots e simulação de partidas completas`.

---

### Task 10: Cliente: transporte local, estado de exibição e fila

**Files:**
- Create: `packages/client/src/{transport.ts,localTransport.ts,displayState.ts}`, `packages/client/test/{localTransport.test.ts,displayState.test.ts,helpers.ts}`
- Modify: `session.ts`/`eventQueue.ts` (só renomear imports)

**Interfaces:**
- Consumes: `createMatch`, `reduce`, `isLegal`, `viewFor`, `filterEvent`, `chooseAction`, `PlayerView`, `GameEvent`.
- Produces: `GameUpdate { view: PlayerView; events: GameEvent[] }`; `SendResult = {ok:true}|{ok:false; reason:string}`; `interface GameTransport { start(): void; send(action: PlayerAction): Promise<SendResult>; stop(): void; onUpdate(cb: (u: GameUpdate) => void): void }`; `class LocalTransport implements GameTransport` com `constructor(opts: {seed: number; humanSeat?: Seat | null /* null = bots em todos os assentos (dev, ?bots=all) */; botDelayMs?: number; nextHandDelayMs?: number; initialScores?: [number,number]; target?: number})` (humano = assento 0, bots nos outros, `nextHand` automático após o atraso; copiar a estrutura do `localTransport.ts` do truco: timer, `stop()`, `MATCH_CLOSED`, validação com `isLegal`); `DisplayState` (`scores`, `turn`, `stage`, `hands: (Card[]|null)[]`, `handSizes`, `stockCount`, `discard`, `melds`, `mortoPiles`, `mortoTaken`, `phase`), `emptyDisplay()`, `applyEvent(s, e): DisplayState`, `fromView(view): DisplayState`, `matchesView(s, view): boolean`.

- [ ] **Step 1: Testes** `displayState.test.ts`: jogar uma partida local com bots em todos os assentos usando o motor e, depois de **cada** evento filtrado para o assento 0, `matchesView(applyEvent(display, event), viewFor(state, 0))` é verdadeiro ao fim de cada ação (padrão do truco); com `parse("7H 7H' 9S")` em `hands[0]`, aplicar `discarded` do primeiro 7♥ remove só aquela cópia.
- [ ] **Step 2: Testes** `localTransport.test.ts` (adaptar `localTransport.test.ts` do truco com `vi.useFakeTimers`): ação ilegal do humano → `{ok:false}` sem mudar o estado; ação legal → update entregue antes da promessa resolver; bots jogam após `botDelayMs` quando é a vez deles; `stop()` impede novas entregas; `nextHand` automático depois de `handOver`.
- [ ] **Step 3: Rodar** FAIL; **Step 4:** implementar; **Step 5:** PASS (`npm test -w @buraco/client`).
- [ ] **Step 6: Commit** `client: transporte local, estado de exibição e fila de eventos`.

---

### Task 11: Cliente: texturas das 52 cartas, layout da mesa e testes de layout

**Files:**
- Create: `packages/client/src/{layout.ts,scenes/BootScene.ts}`, `packages/client/test/layout.test.ts`
- Copy base: `layout.ts` e `BootScene.ts` do truco

**Interfaces:**
- Consumes: `Card`, `RANKS`, `SUITS`.
- Produces (em `layout.ts`): `STAGE {1280,720}`, `CARD_SIZE`, `TEXTURE_SCALE`, `CARD_BACK_KEY`, `cardTextureKey(card: {rank: Rank; suit: Suit}): string` (`card-<rank>-<suit>`; a textura é por valor, **o sprite é por `id`**), `handCardPositions(count: number): Placement[]` (mão do jogador: leque centrado em x=640, `y≈640`, espaçamento adaptativo: 60 cartas cabem em x ∈ [40, 1240], espaçamento mínimo 12 px; com ≤ 14 cartas, espaçamento de até 70 px), `opponentHandPositions(seat: Seat, count: number): Placement[]` (assentos 1, 2, 3 como no truco, leque compactado), `stockPos`, `discardPos`, `mortoPositions(pilesLeft: number): Placement[]` (rotacionados como no print), `meldRowPosition(team: 'mine'|'theirs', index: number, cardCount: number): {x: number; y: number}` (jogos da dupla do jogador acima da mão; os adversários perto do topo; cada jogo é uma fileira de cartas sobrepostas e várias fileiras quebram em linhas), `badgePosition(seat)`.
- `BootScene` gera 52 frentes (`10` cabe: reduzir a fonte do rank para 10), o verso e a sombra, carrega os 2 sons, e vai direto para `Table` (a `MenuScene` só existe na Task 14, que passa a fazer `Boot` ir para `Menu` sem `autostart=1`).

- [ ] **Step 1: Testes** `layout.test.ts`: para `count` em 1, 11, 30, 60, todo `x` de `handCardPositions` fica em [40, 1240] e as posições são estritamente crescentes em `x`, centradas (média de `x` ≈ 640); `handCardPositions(11)` espaçamento ≥ 40; `handCardPositions(60)` espaçamento ≥ 12; `meldRowPosition` não sai do campo (`x` em [0,1280], `y` em [0,720]) para jogos de 3, 7 e 14 cartas e para 8 jogos na mesma dupla (quebra em linhas) sem sobrepor `handCardPositions` (y do jogo + altura < y da mão − 20).
- [ ] **Step 2: Rodar** FAIL; **Step 3:** implementar. Remover do `layout.ts` tudo que é do truco (`VIRA_POS`, `DECK_POS`, `PANEL`, `BUTTONS`, `tablePlay*`).
- [ ] **Step 4: Rodar** PASS. **Step 5: Screenshot de conferência** (`node packages/client/scripts/screenshot.mjs` adaptado do truco, com o dev server ligado): conferir visualmente as 52 frentes e o verso, depois apagar o PNG.
- [ ] **Step 6: Commit** `client: texturas das cartas, layout e leque adaptativo`.

---

### Task 12: Cliente: mesa, seleção e entrada do jogador

**Files:**
- Create: `packages/client/src/{inputMapping.ts,scenes/TableScene.ts,main.ts}`, `packages/client/src/ui/{TableContext.ts,HandView.ts,Hud.ts,ActionButtons.ts,MeldView.ts,seatNames.ts}`, `packages/client/test/inputMapping.test.ts`
- Adaptar do truco: `TableScene`, `TableContext`, `HandView`, `Hud`, `ActionButtons`, `SeatBadge`, `seatNames` (nomes `Juca`, `Bot 2`, `Bot 3`, `Bot 4`; parceiro = assento 2). Remover tudo de aposta/truco/vira.

**Interfaces:**
- Consumes: `PlayerView`, `resolveMeld`, `isLegal`, `LocalTransport`, `layout`.
- Produces (em `inputMapping.ts`, funções puras testáveis): `drawAction(view): PlayerAction | null`; `takeDiscardAction(view, selected: number[]): PlayerAction | null` (com seleção ≥2 cartas: `newMeld`; sem seleção: `extendMeld` no primeiro jogo da dupla que aceita o topo); `meldAction(view, selected: number[]): PlayerAction | null`; `extendAction(view, selected: number[], meldId: number): PlayerAction | null`; `discardAction(view, selected: number[]): PlayerAction | null` (exige exatamente 1 selecionada); `buttonStates(view, selected: number[]): {draw: boolean; takeDiscard: boolean; meld: boolean; discard: boolean}`. Todas devolvem `null` quando a ação não é legal para `view.seat` (usar `isLegalForView` da Task 8).
- Interação (decisão minha): clicar/tocar carta da mão alterna a seleção (carta sobe 20 px); clicar o **monte** = comprar; clicar o **lixo** = pegar o lixo (com a seleção); botões "Baixar" e "Descartar"; clicar um jogo da **própria dupla** com cartas selecionadas = acrescentar. Seleção some a cada `update` do servidor. Clique durante animação é ignorado enquanto a fila não está ociosa.

- [ ] **Step 1: Testes** `inputMapping.test.ts` (estados de `viewFor` montados por `makeHand`): sem seleção `meldAction` e `discardAction` são `null`; selecionar `parse('5H 6H 7H')` na vez e estágio `play` → `meldAction` é `{type:'meld', cardIds:[…]}`; selecionar 2 cartas → `null`; `discardAction` com 1 carta no estágio `draw` → `null`; `drawAction` no estágio `play` → `null`; `takeDiscardAction` sem seleção estende o primeiro jogo da dupla que aceita o topo; com topo `2D` → `null`; `buttonStates` marca só o que é legal; todas as funções devolvem `null` quando não é a vez do `view.seat`.
- [ ] **Step 2: Rodar** FAIL; **Step 3:** implementar `inputMapping.ts`, depois as cenas: `TableScene` constrói a mesa estática (monte com contador, lixo com contagem do monte `(37)` e `lixo` vazio como no print, 2 mortos, mãos dos oponentes só com versos, jogos baixados, `Hud` com placar "Nós x Eles" e botões) lendo `PlayerView`/`DisplayState`. Primeira versão **sem** animações (cada evento apenas atualiza o desenho).
- [ ] **Step 4: Rodar** `npm test -w @buraco/client` PASS e `npm run build -w @buraco/client` PASS.
- [ ] **Step 5: Verificação no navegador:** `npm run dev -w @buraco/client`, abrir `?autostart=1&seed=1&fast=1`, jogar uma mão (comprar, baixar `Baixar`, descartar) e confirmar que a mesa fica consistente com a regra (nenhum erro no console).
- [ ] **Step 6: Commit** `client: mesa, seleção de cartas e botões`.

---

### Task 13: Cliente: animações dos eventos

**Files:**
- Modify: `packages/client/src/ui/animations.ts`, `scenes/TableScene.ts`
- Create: `packages/client/scripts/anim-check.mjs` (adaptar o do truco), `packages/client/src/ui/handSummary.ts` (painel com o breakdown de `HandScore` das duas duplas)

**Interfaces:**
- Consumes: `GameEvent` (Task 5), `DURATIONS`/`zeroDurations` e `tween`/`wait` copiados do truco.
- Produces: `playEvent(scene, event, ctx): Promise<void>` com uma animação por evento: `handStarted` (distribuição de 11 cartas por assento, monte e 2 mortos, `card-deal`), `drew` (carta voa do monte à mão; virada só para o jogador), `discarded` (voa para o lixo, `card-play`), `melded`/`extended` (cartas voam da mão para a fileira do jogo, que reflui), `discardTaken` (o lixo todo voa para a mão de quem pegou), `mortoTaken` (a pilha voa para a mão), `handEnded` (banner "Bateu!" ou "Monte acabou" e painel de `handSummary`), `matchEnded` (banner de vitória). Sprites rastreados por `Card.id` (nunca por `rank-suit`). Com `?fast=1` todas as durações são 0.

- [ ] **Step 1: Teste** em `displayState.test.ts`: cada evento aplicado em sequência rápida (duas ações antes da fila esvaziar) produz o mesmo `DisplayState` final que `fromView` do estado final (a fila garante ordem).
- [ ] **Step 2: Implementar** as animações; `TableScene` enfileira `playEvent` na `EventQueue` para cada evento recebido e só libera o clique quando a fila esvazia.
- [ ] **Step 3: `anim-check.mjs`:** com o dev server ligado e Playwright instalado, joga uma mão (`autostart=1&seed=1`), tira capturas no meio da distribuição e de um voo de carta, e falha se houver `pageerror` ou erro de console. Executar e inspecionar as capturas.
- [ ] **Step 4: Verificar:** `npm test --workspaces` PASS; `fast=1` termina uma partida inteira com 4 bots (parâmetro de dev `?bots=all` que põe bot no assento 0 também) sem erro no console.
- [ ] **Step 5: Commit** `client: animações de compra, descarte, jogos, lixo, morto e batida`.

---

### Task 14: Menu, fim de partida, ajuda e fechamento da fase 1

**Files:**
- Create: `packages/client/src/scenes/{MenuScene.ts,EndScene.ts}`
- Modify: `ui/HelpPanel.ts` (texto das regras do design), `README.md`, `main.ts` (cenas: Boot, Menu, Table, End)
- Create: `packages/client/scripts/match-check.mjs` (adaptar do truco: joga partidas inteiras no navegador clicando a primeira ação legal)

**Interfaces:**
- Consumes: tudo acima. `MenuScene` tem "Jogar" (partida local) e ícone de ajuda; `EndScene` mostra vencedor e pontos por mão e "Jogar de novo" (mesma seed repete a distribuição).

- [ ] **Step 1: Teste** (vitest, `test/victoryText.test.ts`): `victoryText(winner, names)` devolve "Vocês venceram!" / "Os adversários venceram!" conforme a dupla do assento 0.
- [ ] **Step 2: Implementar** as cenas e o texto da ajuda (as regras da seção "Regras" do design, em pt-BR e curtas).
- [ ] **Step 3: Verificação final:** `npm test --workspaces` e `npm run build -w @buraco/client` passam; `match-check.mjs` termina uma partida (`target` reduzido via `?target=300` em modo dev) sem erro de console; conferir a captura da mesa contra o print (monte `(37)` no começo da primeira mão após a compra, `lixo`, mortos, 11 cartas por oponente).
- [ ] **Step 4: README** atualizado (regras implementadas, parâmetros de URL, roadmap: fase 2 sala privada, fase 3 pareamento).
- [ ] **Step 5: Commit** `client: menu, fim de partida, ajuda e verificação da fase 1`.
