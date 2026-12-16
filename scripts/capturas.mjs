// Captura as telas do OmiBomba rodando em localhost, em desktop e celular.
// Ferramenta de quem mexe no visual: não roda no CI nem em produção.
//
//   npm run build:client && PORT=3100 npm start &
//   node scripts/capturas.mjs <pasta-de-saida> [base-url] [perfis]
//
// Precisa do Playwright instalado FORA do projeto (global ou NODE_PATH): ele não
// é dependência daqui, de propósito — são 300 MB de navegador para tirar foto.
//
// perfis: lista separada por vírgula entre desktop, celular, paisagem, pequeno (padrão: todos).
// Gera, por perfil: home, regras, lobby, jogo-contagem, jogo-1..N (durante a partida),
// jogo-menu (o menu da partida aberto), jogo-fim-rodada e fim (quando a partida acaba
// dentro do tempo).
// O servidor precisa estar de pé (PORT=3100 npm start, com `npm run build:client` feito antes).

import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { mkdirSync } from 'node:fs';

const saida = process.argv[2] ?? '/tmp/capturas';
const base = process.argv[3] ?? 'http://localhost:3100';
const pedidos = (process.argv[4] ?? 'desktop,celular,paisagem,pequeno').split(',');
mkdirSync(saida, { recursive: true });

const PERFIS = {
  desktop: { viewport: { width: 1366, height: 820 }, deviceScaleFactor: 1, hasTouch: false, isMobile: false },
  celular: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true },
  paisagem: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true },
  pequeno: { viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true },
};

const browser = await chromium.launch();
for (const nome of pedidos) {
  const perfil = PERFIS[nome];
  if (!perfil) { console.error('perfil desconhecido:', nome); continue; }
  const ctx = await browser.newContext(perfil);
  const page = await ctx.newPage();
  const erros = [];
  page.on('pageerror', (e) => erros.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  let cdp = null;
  const foto = async (rotulo, opts = {}) => {
    await page.screenshot({ path: `${saida}/${nome}-${rotulo}.png`, ...opts });
    console.log(`${nome}-${rotulo}.png`);
    // A foto de página inteira de uma tela mais alta que a janela (a sala, no celular)
    // desliga a emulação de toque do Chromium: `(pointer: coarse)` passa a dar falso, e a
    // partida apareceria com as teclas no lugar dos controles de toque. Religa.
    // A sessão fica aberta até o fim: fechá-la desfaz o que ela ligou.
    if (opts.fullPage && perfil.hasTouch) {
      cdp ??= await ctx.newCDPSession(page);
      await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
    }
  };
  const clicar = async (texto) => page.getByRole('button', { name: texto, exact: false }).first().click();

  await page.goto(base);
  await page.waitForTimeout(600);
  await page.getByLabel('Seu apelido').fill('Joca');
  await foto('home', { fullPage: true });

  await clicar('Como se joga');
  await page.waitForTimeout(400);
  await foto('regras');
  await page.getByRole('button', { name: /Entendi/ }).click();

  await page.getByRole('button', { name: /^Criar sala/ }).click();
  await page.waitForTimeout(900);
  for (let i = 0; i < 4; i++) {
    await page.getByRole('button', { name: /\+ ?Bot|Chamar bot|Adicionar bot/i }).first().click().catch(() => {});
    await page.waitForTimeout(250);
  }
  await page.waitForTimeout(400);
  await foto('lobby', { fullPage: true });

  // Uma rodada só: a partida acaba a tempo de fotografar o fim.
  await page.getByRole('button', { name: '1', exact: true }).first().click().catch(() => {});
  await page.getByRole('button', { name: /Estou pronto|Pronto/i }).first().click().catch(() => {});
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: /Começar/i }).first().click();
  await page.waitForTimeout(1200);
  await foto('jogo-contagem');

  // Joga um pouco: solta bomba e foge, para aparecer bomba, fogo e caixa quebrando.
  await page.waitForTimeout(2200);
  const tecla = async (k, ms) => { await page.keyboard.down(k); await page.waitForTimeout(ms); await page.keyboard.up(k); };
  await page.keyboard.press('Space');
  await page.waitForTimeout(150);
  await foto('jogo-1');
  await tecla('ArrowRight', 300);
  await tecla('ArrowDown', 300);
  await tecla('ArrowLeft', 300);
  await page.waitForTimeout(1500);
  await foto('jogo-2');
  await page.waitForTimeout(350);
  await foto('jogo-3');
  // O menu da partida (conversa, som, regras, sair, encerrar): abre, fotografa e fecha.
  await page.getByRole('button', { name: 'Menu da partida' }).first().click();
  await page.waitForTimeout(450);
  await foto('jogo-menu');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(350);
  for (let i = 4; i <= 9; i++) {
    await page.waitForTimeout(2500);
    await foto(`jogo-${i}`);
  }
  // Espera o fim da partida (os bots se resolvem), até um teto. A faixa do fim
  // da rodada aparece uns segundos antes da folha do fim.
  try {
    await page.locator('.rodada-fim').first().waitFor({ timeout: 150_000 });
    await page.waitForTimeout(600);
    await foto('jogo-fim-rodada');
    // Rodada empatada (a arena fechou em cima de todos) não acaba a partida: vem outra.
    await page.getByRole('region', { name: 'Fim da partida' }).waitFor({ timeout: 240_000 });
    await page.waitForTimeout(1200);
    await foto('fim');
  } catch {
    console.log(`${nome}: a partida não acabou no tempo; sem captura do fim`);
    await foto('jogo-tarde');
  }
  if (erros.length) console.log(`${nome}: ERROS NO CONSOLE:\n  ${erros.slice(0, 10).join('\n  ')}`);
  await ctx.close();
}
await browser.close();
