# Buraco

Buraco 2x2 no navegador (Vite + Phaser), com motor de regras em TypeScript puro.
Na fase 1 o jogo é local: você e o Bot 3 contra o Bot 2 e o Bot 4.

## Como rodar

```
npm install
npm run dev -w @buraco/client
npm test --workspaces
npm run build -w @buraco/client
```

## Pacotes

- `@buraco/engine`: regras, pontuação, bots e a visão filtrada por assento (`viewFor`, `filterEvent`). Sem dependências de navegador.
- `@buraco/client`: Vite + Phaser. Cenas Boot, Menu, Table e End. O cliente só lê `PlayerView` e eventos filtrados, nunca o estado do motor.

## Regras implementadas

- 2 baralhos de 52 cartas (104), sem coringas de baralho. O **2 é o coringa**, no máximo 1 por jogo; o 2 do naipe da sequência, na sua posição natural, é carta normal. Exceção: uma trinca só de 2 é permitida e conta como jogo limpo.
- Duplas nos assentos 0 e 2 contra 1 e 3. 11 cartas para cada um, 2 mortos de 11, monte de 38. O lixo começa vazio.
- O assento 0 abre a primeira mão; o carteador gira a cada mão.
- Na vez: comprar do monte **ou** pegar o lixo; baixar jogos; descartar.
- Jogos: trinca (3+ cartas do mesmo valor) e sequência (3+ cartas seguidas do mesmo naipe; A-2-3 e Q-K-A valem, K-A-2 não). Os jogos são da dupla.
- **Lixo fechado:** só pega o lixo quem usa a carta do topo na mesma jogada (jogo novo com ao menos 2 cartas da mão, ou acréscimo a um jogo da dupla). Topo 2 não se pega.
- **Buraco** = jogo com 7+ cartas: limpo 200, sujo 100, real (sequência limpa do A ao A, 14 cartas) 500.
- **Morto:** quem fica sem cartas pega o morto da dupla e continua. Dupla sem morto no fim da mão perde 100. Depois que a dupla pegou o morto, enquanto não tiver buraco, uma jogada não pode deixar menos de 2 cartas na mão e a última carta não pode ser descartada.
- **Bater** exige o morto já pego e ao menos 1 buraco; vale +100. Se o monte acaba e o jogador da vez não pode comprar nem pegar o lixo, a mão termina sem batida.
- Valores: ás 15, 2 vale 20, 3 a 7 valem 5, 8 a K valem 10. Cartas nos jogos somam; as que sobram nas mãos descontam.
- Partida até **3000**: vence a dupla que chega a 3000 com mais pontos que a outra; empate continua.

## Parâmetros de URL

| Parâmetro | Efeito |
|---|---|
| `seed=N` | Semente do baralho (e dos bots). "Jogar de novo" repete a mesma semente. |
| `autostart=1` | Pula o menu e começa a partida. |
| `fast=1` | Zera as animações e as pausas dos bots (testes). |
| `target=N` | Partida até N pontos em vez de 3000 (verificações). |
| `bots=all` | Bots nos quatro assentos; a mesa mostra a visão do assento 0. |

## Verificação no navegador

Com o servidor de desenvolvimento em `:5173` e o Playwright instalado (ou `PLAYWRIGHT_MODULE` apontando para ele):

```
node packages/client/scripts/match-check.mjs   # partidas inteiras até 300 pontos, "Jogar de novo", menu e ajuda
node packages/client/scripts/anim-check.mjs    # animações de distribuição, compra, descarte e fim de partida
```

As capturas vão para `$SHOTS` (padrão `./shots`).

## Roadmap

1. Fase 1: jogo local (você + parceiro bot contra 2 bots), motor puro. **Concluída.**
2. Fase 2: sala privada online (servidor com socket.io, amigos por código de sala, bots nos lugares vazios).
3. Fase 3: pareamento automático com outros jogadores.
