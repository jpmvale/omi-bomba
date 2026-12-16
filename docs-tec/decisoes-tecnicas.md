# Decisões técnicas (ADR-O*)

Cada decisão: o que, por quê, e o que se perde. Mudou uma, escreve outra que a substitui.

## ADR-O01 — Família B do guia: Node + Redis, sem banco

Mesmo arranjo do Dominó e do FDP: workspaces npm, `server` com Hono + `ws` num processo
só, cliente Vite + React servido pelo mesmo processo, Redis sem persistência para as salas
vivas. Não há dado insubstituível (não há contas nem histórico), então não há Postgres
nem backup de banco. **Perde-se:** contas e ranking, que ficam para quando houver motivo.

## ADR-O02 — Servidor autoritativo a 20 passos por segundo

O motor (`packages/rules`) é puro e determinístico: `passo(estado) → estado`. O servidor
dá um passo a cada 50 ms (`TICK_MS`); o cliente só manda a intenção (`game:input`:
direção apertada e bomba) e desenha o que recebe. Ninguém consegue andar através de
parede ou soltar duas bombas mexendo no cliente.
**Perde-se:** latência. Com 50 ms de passo mais a rede, a tecla aparecia na tela em
~100–150 ms. Os outros jogadores seguem interpolados entre os dois últimos quadros; o
próprio boneco passou a ser previsto no cliente (ADR-O13).

## ADR-O03 — Posições inteiras e movimento de casa em casa

Posição é a casa (`x`, `y` inteiros) mais um movimento em curso com progresso de 0 a
1000 (`UNIDADE`). Nada de ponto flutuante no motor: a simulação dá o mesmo resultado em
qualquer máquina, e os testes podem comparar estados inteiros. Virar só no centro da
casa elimina o "raspar na quina" que exigiria correção de colisão.

## ADR-O04 — Quadro (`game:frame`) separado do retrato da sala (`room:state`)

`room:state` sobe a versão da sala e vai quando algo da SALA muda (entrou alguém, fim de
rodada). `game:frame` vai a cada passo, sem versão, com a arena projetada. A grade (195
casas) só vai no quadro quando muda (`gradeVersao`), e o quadro é serializado uma vez por
sala, não por pessoa: todos veem a mesma arena. A tecla não passa por `commit`, para não
mandar o retrato inteiro a cada seta.

## ADR-O05 — O que está escondido não sai do servidor

O que tem dentro de cada caixa (`ocultos`) e a semente do sorteio ficam fora da projeção
(`project`, por lista de permissão). O bot recebe a mesma visão (`VisaoDoBot` sem
`ocultos`), então não "sabe" onde estão os itens — o teste confere que a decisão não muda.

## ADR-O06 — Arena que fecha em espiral

Sem isso, rodadas entre bots cautelosos (ou pessoas) acabavam em empate por tempo com
frequência. Depois dos minutos escolhidos na sala (1, 3 ou 5) cai um bloco a cada 8
passos, de (1,1) em espiral até o centro; o bot trata as próximas casas da espiral como
perigo. O fim da espiral é o teto da rodada — não há mais um relógio separado. A queda
dos blocos é desenhada só no cliente: a espiral é geometria fixa, e o passo de cada bloco
é `fechaNoPasso + k * 8`, então nada disso precisa ir no quadro.

## ADR-O07 — Bot ao volante na queda, bot de vez na saída

Diferente do Dominó, não há pausa: um jogo em tempo real não pode parar para esperar
alguém. Quem cai ou vai para segundo plano tem o personagem dirigido pelo bot (médio) até
voltar; quem sai ou é expulso vira bot permanente. A rodada nunca para.

## ADR-O08 — Personagem é cosmético

Os 8 personagens só mudam desenho e cor. Poder diferente por personagem pede
balanceamento que ainda não existe; quando existir, é uma RN nova.

## ADR-O09 — Desenho em canvas, não DOM

195 casas, até 5 jogadores, bombas e chamas a 60 fps: no DOM seriam centenas de nós
mudando por quadro. O canvas desenha tudo de uma vez, com `devicePixelRatio`.

## ADR-O10 — Bot não planeja de duas casas que discordam

O bot planeja a partir da casa para onde está indo. No meio do caminho entre A e B, o plano
feito de B dizia "volta para A" e, depois de inverter, o plano feito de A dizia "vai para
B": o bot tremia no lugar (20 casos em 30 partidas simuladas no difícil). Três correções,
cada uma fechando um caminho desse laço: (1) ao chegar ao alvo andando, o bot solta a
direção em vez de cair no passeio ao acaso; (2) só inverte se o plano feito da casa de
onde saiu também mandar ficar ou seguir por lá; (3) no motor, quem dá meia-volta para no
centro da casa a que voltou, sem levar a sobra do passo adiante (RN-21). A simulação
agora tem um teste que conta esse tremor e exige zero.

## ADR-O11 — Quem matou quem sai do fogo, não de um palpite

Cada chama guarda os donos das bombas cujo fogo passou por ela (`donos`). A morte credita
o primeiro dono que não é a vítima; os outros viram assistência. Corrente de bombas
credita o dono da bomba cujo fogo chegou à casa, não quem começou a corrente. O histórico
(`abates`) vai inteiro no fim da rodada e da partida; durante a rodada o quadro de 20 por
segundo leva só os da rodada.

## ADR-O12 — Itens com efeito, não com estado novo por item

Bomba, chute e caveira são campos do jogador (`bombas`, `chute`, `maldicao`), e a bomba
chutada tem um `deslize` igual ao movimento do jogador. Sorteios novos (qual maldição,
onde caem os itens de quem morreu) saem de `createRng(semente:motivo:passo:jogador)`: o
motor continua puro e a mesma partida repetida dá o mesmo resultado.

## ADR-O13 — O próprio boneco é previsto no cliente, com a mesma regra

O "lag" que se sentia ao andar era a soma de ida da tecla, espera do passo, volta do
quadro e o quadro de interpolação. A regra de andar saiu do `engine` para
`packages/rules/src/movimento.ts` (`moverJogador`), e o cliente a roda para o próprio
jogador num relógio de passos local (`app/src/jogo/previsao.ts`). Cada `game:input` leva
um `seq`; o motor guarda o último aplicado e o passo em que chegou (`entradaSeq`,
`entradaPasso`), e o quadro os devolve. Com isso o cliente sabe a que passo local o
retrato do servidor corresponde, parte dele e repassa as entradas que vieram depois.
Correção pequena desliza em ~70 ms; salto grande é salto.
O servidor continua a autoridade: a previsão só decide o desenho. Bomba recém-solta entra
na previsão para barrar a volta, como no servidor. O teste `app/test/previsao.test.ts`
simula a rede (150 ms de ida e volta, e oscilando) e compara com o mesmo jogo sem atraso.
**Perde-se:** um pouco de verdade na tela. Quem joga vê o próprio boneco onde ele VAI
estar; uma bomba alheia que ainda não chegou pode fazer a tela voltar meia casa.

## ADR-O14 — Toque guardado só para gente

`aplicarEntrada(..., { guardarToque: true })` guarda a direção apertada por 6 passos
(`toque`). Sem isso, a tecla apertada e solta entre dois passos do servidor sumia (duas
mensagens no mesmo passo), e a curva só saía se a tecla estivesse segurada exatamente no
centro da casa. A tecla que só repete o rumo atual não sobrescreve o toque: é o que chega
quando a pessoa solta a curva e volta à tecla que segurava. O bot não usa: decide a cada
passo, e com o toque guardado andaria uma casa a mais do que decidiu.

## ADR-O15 — Bomba na mão e no ar não está em casa nenhuma

A luva e o fantasma acrescentam dois estados à bomba: `carregadaPor` e `voo`. Só a bomba
no chão (`noChao`) ocupa casa, barra caminho, explode e é detonada por fogo; nos outros
dois estados o pavio fica parado (`explodeNoPasso` anda junto com o relógio). O voo guarda
origem, direção e quantas casas anda; o quique só estende `casas`, e passar da borda é
módulo da largura — o desenho faz a mesma conta. O fantasma é um campo do morto
(`fantasma`, com o índice no `ANEL`), não um jogador a mais: placar, registro e ordem da
partida não mudam. Cada volta da borda marca o abate (`voltou`), e o invariante de mortos
passa a ser "abates da rodada menos voltas".

## ADR-O16 — Identidade própria: brinquedo de arcade à noite

O cliente nasceu com o Nocturne do FDP (roxo sobre escuro) e parecia mais um da família. A
rodada visual de dezembro de 2026 deu ao OmiBomba cara própria: fundo de noite índigo, a
**cor da ação é o fogo** (âmbar → laranja → vermelho, com texto escuro por cima), volumes
gordinhos com contorno e botão que afunda. Os tokens moram em `app/src/estilos/tokens.css`,
os componentes em `componentes.css`, e o guia para quem chega está no cabeçalho de
`estilos.css`. `app/test/contraste.test.ts` lê o `tokens.css` de verdade e cobra 4,5:1 de
todo par de texto e fundo (3:1 para foco e contorno): par novo entra no teste.
Duas regras que custaram caro e ficam escritas: **não animar `transform` na raiz de uma
tela** (prende todo `position: fixed` de dentro: a barra de ação da sala foi parar no fim
da página) e **a posição dos avisos é da tela**, por variável CSS (`--avisos-*`), porque
cada tela tem um lugar diferente onde eles não cobrem nada.
**Perde-se:** a troca direta de componente com o FDP e o dominó.

## ADR-O17 — Toda a arte é código, e nenhum emoji é ícone

Estende o ADR-O09. Personagens, cenário, bomba, fogo, itens e ícones são desenhados em
canvas, SVG ou CSS: nada de imagem nem de fonte de ícone, e a CSP continua fechada em
`'self'`. Emoji saiu de todo lugar: muda de desenho a cada sistema e não escala com a casa.
O item do placar e das regras é **o mesmo desenho da arena** (`IconeDeItem` chama
`desenharItem`), e o retrato é o mesmo boneco (`Retrato` chama `desenharPersonagem`).
Os oito personagens têm silhueta própria sobre um esqueleto comum (`personagens.ts` e
`boneco-*.ts`), com níveis de detalhe pelo tamanho: abaixo de ~30 px o detalhe fino some
de propósito. O corpo tem de dar 3:1 contra o chão, ou ganha fio claro por fora (o Carvão,
o fantasma, o queimado); o teste cobra.
**Perde-se:** um artista não consegue trocar um sprite sem mexer em código.

## ADR-O18 — Efeito nasce na chegada do quadro; o desenho não inventa regra

Explosão, lasca de caixa, item pego, morte e bloco caído viram efeito em `receberQuadro`
(`jogo/arena.ts` → `jogo/efeitos.ts`), e não na pintura: dois quadros podem chegar entre
duas pinturas, e o efeito do primeiro se perderia. Partículas e efeitos vivem em anéis de
tamanho fixo (260 e 48), e uma corrente só enfeita as primeiras explosões: as outras já
nascem dentro do fogo. O chão, as paredes e as caixas ficam numa camada fora da tela que
só repinta as casas que mudaram. Fogo vencido não se desenha, e no fim da rodada as bombas
ficam de pavio parado: o motor para nessa fase mas o `passo` segue. Com
`prefers-reduced-motion` não há tremor e as partículas minguam.
A animação do passo sai da **posição** do boneco, não de `anda`: um pé por casa, e a
cadência acompanha a velocidade sozinha (com `anda` virava tremedeira a 6,4 casas/s).
Medido em Chromium sem GPU: 2 ms por quadro sem fogo e 8,7 ms no pior caso inventado (20
bombas, 81 chamas), a 26 px e DPR 3. **Não medido em celular de verdade.**

## ADR-O19 — Som sintetizado no navegador, sem arquivo

Os 31 efeitos são receitas de Web Audio (`app/src/som/sons.ts`): nenhum arquivo de áudio,
nenhuma dependência, ~7 KB comprimidos. O contexto só nasce no primeiro gesto (regra de
autoplay), é suspenso com a aba oculta e, **mudo, não custa nada**. A saída passa por
compressor e teto: oito explosões somadas cruas dariam +12 dBFS, e saem a −2. Doze vozes
no máximo, e explosões do mesmo passo viram uma só com réplicas.
`somDoQuadro` traduz os eventos do quadro em sons com uma função pura (`sonsDoQuadro`,
testada) e **lembra o que já soou**: no passo em que a partida acaba o `room:state` chega
antes do `game:frame` do mesmo passo, e sem memória a fanfarra ou tocava duas vezes ou não
tocava. Botão toca sozinho por delegação (`data-som="nenhum"` cala, `data-som="<nome>"`
troca). A explosão é a referência de volume, medida com ponderação A, porque no
alto-falante do celular o grave dela não existe.
**Perde-se:** ninguém ouviu antes de publicar. Os sons foram afinados por medida (pico,
nível, espectro), não por ouvido. No iOS com a chave de silêncio ligada o Web Audio fica
mudo; contornar pediria um elemento `<audio>`.

## ADR-O20 — A partida tem três formatos e a página não rola

Em pé (celular e tablet em pé), deitado (paisagem com até 540 px de altura) e largo (900 px
ou mais): as mesmas consultas em `screens/jogo/uso.ts` e em `estilos/jogo.css`. A arena vai
de borda a borda e o canvas é medido pelo contêiner (`ResizeObserver`), com casa inteira e
DPR até 3: 24 px em 360×640, 26 em 390×844, 30 em 844×390, 60 em 1366×820. Durante a
partida `html[data-partida]` trava a rolagem; nada rola, nada dá zoom, nada seleciona.
Deitado é o melhor jeito de jogar no celular: a arena ocupa a altura toda e os polegares
ficam nas laterais. O tablet em pé ficou no formato "em pé", com a conversa na gaveta: um
painel lateral ali custaria metade da casa.
O relógio conta até **a arena começar a fechar**, que é o que o jogador quer saber, e não
até o teto da rodada. "Sair" e "Encerrar partida" pedem confirmação e moram no menu, longe
dos polegares. A tela fica acesa (`wakeLock`) enquanto a partida dura.

## ADR-O21 — Direcional de área única, com zona morta e histerese

O direcional continua uma área só (o dedo arrasta de uma direção para outra sem levantar),
agora com a conta numa função pura e testada (`jogo/direcional.ts`): zona morta de 20% do
raio parado e 11% andando, e o eixo só troca quando o outro passa de 1,28 vezes — é o que
impede a tremedeira a 45°. A área de toque é maior que o desenho, o botão da bomba age no
`pointerdown`, e os dois polegares valem ao mesmo tempo (conferido com toques simultâneos).
Os controles de toque aparecem por `pointer: coarse` ou depois do primeiro toque real; o
`maxTouchPoints > 0` de antes punha direcional em notebook com tela de toque. Canhoto troca
os lados e fica em `localStorage`, por aparelho. Tecla apertada dentro de um diálogo não é
do jogo: sem isso, Enter no botão de confirmação soltava bomba.

## ADR-O22 — Movimento fluido: o desenho não volta, a correção desliza, a curva tardia vale

A sensação de "preso na grade" tinha três causas, medidas desenhando a posição prevista
quadro a quadro, a 60 por segundo, contra um servidor em tempo contínuo
(`app/test/previsao.test.ts`, "o desenho do próprio boneco, quadro a quadro"):

1. **Vai e volta de 1/5 de casa, 20 vezes por segundo.** O retrato do servidor era limitado
   ao passo local de *agora*; quando a entrada chegava ao servidor antes do passo local
   previsto (ida curta, de até ~15 ms, e a defasagem entre os relógios sorteada ao abrir a
   partida), o mesmo quadro valia um passo no fim de um passo local e outro no começo do
   seguinte. Andando reto, o boneco ia +0,27 e −0,13 casa a cada passo — em algumas
   partidas sim, em outras não. O teto agora é o passo local em que o quadro **chegou**,
   fixo para aquele quadro.
2. **Correção que estalava.** Só desvio acima de 0,35 casa deslizava; o mais comum, de um
   passo (0,2 casa), saltava na tela. Agora desliza tudo que o alvo pula além do que o
   boneco anda naquele quadro (com folga para a meia-volta). No roteiro com curvas,
   paradas e meias-voltas, o pior salto entre quadros caiu de 0,27 para 0,07–0,2 casa, e
   os saltos visíveis (acima de 0,06 casa) caíram pela metade.
3. **Curva tardia perdida.** Quem passava do centro da esquina e apertava para o lado
   seguia até o pilar e parava de cara para ele. Agora recua até a esquina e vira (RN-26,
   `curvaPerdida` em `movimento.ts`), espelho do toque do ADR-O14. Recua sem trocar o rumo,
   senão a tecla que seguia segurada viraria meia-volta e desfaria a curva.

**Perde-se:** a regra fica um pouco maior, nas duas pontas (o cliente roda a mesma função).
O que resta de salto é inerente a prever a 20 passos por segundo sem relógio combinado com o
servidor: a entrada pode valer um passo antes ou depois do previsto, e a tela desliza a
diferença. Soltar a tecla parando entre duas casas veio depois, no ADR-O23.

## ADR-O23 — Gente para entre duas casas ao soltar a tecla

Escolhido por João Pedro em 16/12/2026, depois do ADR-O22: terminar a casa ao soltar era
o resto da sensação de "preso na grade". Continua a posição inteira do ADR-O03 (casa mais
progresso de 0 a 1000); o que muda é que o movimento em curso pode ficar parado. Quem está
entre duas casas ocupa a mais perto, como já ocupava andando: bomba, fogo, item e
fechamento não mudaram. Apertar de novo segue, inverter volta, e apertar para o lado usa a
curva perdida (RN-26), que para quem não segura o rumo vale além de meia casa: parado em
3,7 de uma fileira, ↓ recua até a 3 se a 4 é pilar.
O bot termina a casa: ele planeja a partir da casa para onde está indo, e parado no meio
planejaria do lugar errado para sempre. Por isso o jogador ganhou `paraAoSoltar`, ligado
pela entrada de gente (`guardarToque`) e desligado pela do bot, inclusive o bot ao volante
de quem caiu; não sai no quadro (o cliente só prevê a si mesmo, que é gente).
O desenho passou a dizer "andando" pela posição entre dois quadros, e não pela existência
de movimento em curso: parado entre casas não mexe os pés.
**Perde-se:** o toque rápido que dava exatamente uma casa agora dá um passo (1/5 de casa).
Para acertar uma casa só, segura-se até lá.

