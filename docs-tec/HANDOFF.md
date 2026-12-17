# HANDOFF

## Estado

- Jogo jogável de ponta a ponta: sala com link, escolha de personagem, bots em 3 níveis,
  arena 15×13 a 20 passos/s, bombas, corrente, caixas, itens de fogo, velocidade, bomba,
  chute, luva (carrega e arremessa) e caveira, itens de quem morre espalhados, mortos
  jogando como fantasma na borda (e voltando se pegarem alguém), arena que fecha (1, 3 ou
  5 min) com blocos caindo do céu, registro de quem pegou quem com KDA no fim, revanche,
  chat, queda com bot ao volante.
- O próprio boneco é previsto no cliente com a mesma regra do servidor (ADR-O13); os
  outros seguem interpolados. Em dezembro de 2026 o desenho dele deixou de ir e voltar em
  rede rápida, as correções passaram a deslizar e a curva pedida logo depois da esquina
  passou a valer (ADR-O22, RN-26). Soltar a tecla para onde está, mesmo entre duas casas;
  o bot termina a casa (ADR-O23, RN-20).
- Controles: teclado (setas/WASD + espaço) e toque (direcional de área única + botão de
  bomba, dois polegares, canhoto opcional).
- **Rodada visual de dezembro de 2026** (ADR-O16 a O21): identidade própria (noite e
  fogo), design system em `app/src/estilos/`, oito personagens redesenhados com quatro
  direções e poses, arena com volume, fogo, partículas e tremor, 31 efeitos sonoros
  sintetizados, e a tela da partida refeita para celular em pé, deitado, tablet e desktop.
  Tudo só no cliente: `packages/` e `server/` não mudaram. Capturas em
  `docs/capturas/rodada-visual/`.
- Testes: motor, bot (com simulação de partidas inteiras conferindo invariantes), sala,
  servidor de ponta a ponta, previsão do cliente contra rede simulada, contrato do Redis
  (só com `REDIS_URL`).
- No ar em <https://omi-bomba.imp-software.cloud> desde 03/11/2026 (primeiro deploy
  `6d01cc9`). `DEPLOY_ENABLED=true`: push em `main` com CI verde publica sozinho. Sonda
  interna de minuto e sonda externa (Synthetic Monitoring) ativas.

## O que a rodada visual NÃO conferiu

Tudo foi visto e medido em Chromium (Playwright), com toque emulado. Falta gente de verdade:

- **Celular real**, Android e iPhone: dois polegares, entalhe e áreas seguras, vibração,
  tela acesa, tela cheia, desempenho da arena (os números do ADR-O18 são sem GPU).
- **Ouvido.** Os sons foram afinados por medida, ninguém ouviu. No iPhone com a chave de
  silêncio ligada não sai som (ADR-O19).
- Safari e Firefox: nenhum dos dois roda no ambiente em que isto foi feito.

Ficou para decidir, em ordem de importância: a bomba é azul na marca e no botão e quase
preta na arena; o bloco do fechamento (rosa com X) pesa quando o anel inteiro fecha; em
390×844 sobram ~130 px entre os poderes e os controles; "Vai!" é verde e a contagem âmbar;
`icone.png` não tem margem de ícone adaptável. `scripts/gerar-marca.mjs` regenera os PNG
sem comprimir: os que estão em `app/public/` foram recomprimidos à mão.

Achados da revisão que já existiam antes e não foram mexidos: o texto do chat some quando o
servidor recusa por pressa (1 mensagem por segundo); a direção segurada não é reenviada
depois de reconectar; um engasgo de ~50 ms quando chega `room:state` no meio da partida.

`scripts/capturas.mjs` fotografa home, regras, sala, partida e fim em quatro tamanhos.
Precisa do Playwright fora do projeto e, para rodar várias vezes, do servidor com
`TRUST_PROXY=1` (o limite é de 20 salas por hora por IP).

## Próximos passos

1. Jogar com gente de verdade e ajustar números (pavio, velocidade, densidade de caixas).
2. Itens novos, um por vez, cada um como RN em `docs/regras.md`.
3. Prever também o fantasma na borda (hoje ele segue o quadro do servidor, interpolado).
3. Predição de movimento no cliente se a latência incomodar (ADR-O02).

## Como verificar

```bash
npm install && npm run typecheck && npm test
npm run build:client && npm start   # http://localhost:3000
```
