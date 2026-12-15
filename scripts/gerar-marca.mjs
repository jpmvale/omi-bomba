/**
 * Gera `app/public/og.png` (cartão do convite, 1200×630) e `icone.png`
 * (512×512) a partir de HTML, com o Chromium já instalado na máquina.
 *
 *   NODE_PATH=$(npm root -g) node scripts/gerar-marca.mjs
 *
 * Os PNGs vão para o git: são estáticos e quase nunca mudam. O Playwright não
 * é dependência do projeto; rode onde ele estiver disponível.
 */

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

// `require` e não `import`: assim acha o Playwright global pelo NODE_PATH.
const { chromium } = createRequire(import.meta.url)('playwright');

const publico = fileURLToPath(new URL('../app/public/', import.meta.url));
const bomba = readFileSync(`${publico}favicon.svg`, 'utf8');
// A bomba sem o quadrado de fundo do ícone: no cartão ela é o "O" da marca.
const bombaSolta = bomba.replace(/<rect width="64" height="64"[^>]*\/>/, '');
// A Inter vai embutida: a máquina que gera pode não ter a fonte instalada, e
// o cartão com a fonte do sistema não é a marca.
const inter = readFileSync(fileURLToPath(new URL('../app/src/fontes/inter-latin.woff2', import.meta.url))).toString('base64');
const fonte = `<style>@font-face{font-family:Inter;font-weight:100 900;src:url(data:font/woff2;base64,${inter}) format('woff2')}</style>`;

// As cores são as de `app/src/estilos/tokens.css`: noite, fogo e texto.
const og = `<!doctype html><html><head>${fonte}</head><body style="margin:0">
<div style="position:relative;overflow:hidden;width:1200px;height:630px;background:radial-gradient(ellipse 90% 60% at 50% 115%,rgba(255,110,31,.42),transparent 70%),radial-gradient(ellipse 70% 45% at 10% -12%,rgba(86,112,196,.42),transparent 70%),#0b0f1f;font-family:Inter,system-ui,sans-serif;color:#f4f1ea;display:flex;flex-direction:column;align-items:center;justify-content:center;box-sizing:border-box">
  <div style="position:absolute;left:-60%;right:-60%;bottom:-2px;height:46%;background:linear-gradient(rgba(157,184,255,.2) 2px,transparent 2px) 0 0/90px 90px,linear-gradient(90deg,rgba(157,184,255,.2) 2px,transparent 2px) 0 0/90px 90px;transform:perspective(520px) rotateX(62deg);transform-origin:50% 100%;-webkit-mask-image:linear-gradient(to top,#000,transparent 80%)"></div>
  <div style="position:relative;display:flex;align-items:center;font-size:176px;font-weight:900;letter-spacing:-.05em;line-height:1;white-space:nowrap">
    ${bombaSolta.replace('<svg ', '<svg style="align-self:flex-start;width:1.2em;height:1.2em;margin:-.21em -.22em -.2em -.14em;flex:none" ')}
    <span style="text-shadow:0 .055em 0 #05070f">mi</span><span style="padding-right:.04em;background:linear-gradient(100deg,#ffd34d 0%,#ff8a1f 55%,#ff4d2e 100%);-webkit-background-clip:text;color:transparent;filter:drop-shadow(0 .055em 0 #b23a0e)">Bomba</span>
  </div>
  <div style="position:relative;font-size:40px;font-weight:600;color:#b8bdd8;margin-top:34px;letter-spacing:-.01em">Bombas, caixas e amigos · até 5 na arena, pelo link</div>
</div></body></html>`;

const icone = `<!doctype html><html><body style="margin:0;background:#0b0f1f">
${bomba.replace('<svg ', '<svg width="512" height="512" ')}
</body></html>`;

const navegador = await chromium.launch();
const pagina = await navegador.newPage();
for (const [nome, html, largura, altura] of [['og.png', og, 1200, 630], ['icone.png', icone, 512, 512]]) {
  await pagina.setViewportSize({ width: largura, height: altura });
  await pagina.setContent(html);
  await pagina.evaluate(() => document.fonts.ready);
  await pagina.screenshot({ path: `${publico}${nome}`, clip: { x: 0, y: 0, width: largura, height: altura } });
  console.log(`gerado ${nome}`);
}
await navegador.close();
