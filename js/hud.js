/* =====================================================================
 * hud.js — Interface 2D desenhada num p5.Graphics e sobreposta ao 3D
 * (mira, barra de integridade do boneco, placar, mensagens e ajuda).
 * ===================================================================== */

'use strict';

function drawCrosshair(g, x, y) {
  const spread = 6 + 10 * (GAME.shotTimer / GAME_CFG.shotCooldown);
  g.push();
  g.stroke(0, 0, 0, 90);
  g.strokeWeight(3.5);
  g.noFill();
  g.circle(x, y, 26);
  g.stroke(255, 255, 255, 230);
  g.strokeWeight(1.8);
  g.circle(x, y, 26);
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    g.line(x + dx * spread, y + dy * spread, x + dx * (spread + 8), y + dy * (spread + 8));
  }
  g.pop();
}

function drawHpBar(g) {
  const x = 22, y = 22, w = 250, h = 20;
  const pct = GAME.hp / GAME_CFG.snowmanMaxHP;
  g.push();
  g.noStroke();
  g.fill(8, 14, 26, 200);
  g.rect(x - 6, y - 6, w + 12, h + 30, 9);
  g.fill(40, 50, 65);
  g.rect(x, y, w, h, 5);
  const r = lerpNum(70, 255, 1 - pct);
  const gb = lerpNum(235, 80, 1 - pct);
  g.fill(r, gb, lerpNum(255, 70, 1 - pct));
  if (pct > 0) g.rect(x, y, w * pct, h, 5);
  g.fill(235, 242, 252);
  g.textSize(12.5);
  g.textAlign(LEFT, TOP);
  g.text('☃ integridade do boneco — ' + Math.ceil(GAME.hp) + '%', x, y + h + 6);
  g.pop();
}

function drawScore(g) {
  g.push();
  g.textAlign(RIGHT, TOP);
  g.noStroke();
  g.fill(8, 14, 26, 200);
  g.rect(width - 232, 16, 216, 64, 9);
  g.fill(255, 217, 102);
  g.textSize(26);
  g.text('PONTOS ' + GAME.score, width - 28, 24);
  g.fill(200, 215, 235);
  g.textSize(13);
  const extra = GAME.cannons.length > 0
    ? ' · canhões: ' + GAME.cannons.length
    : ' · próxima onda...';
  g.text('ONDA ' + Math.max(1, GAME.wave) + extra, width - 28, 56);
  g.pop();
}

function drawCenterMessage(g) {
  if (!GAME.msg || !GAME.msg.title) return;
  const remain = GAME.msg.until - millis() / 1000;
  const a = clampNum(remain / 0.4, 0, 1) * 255;
  g.push();
  g.textAlign(CENTER, CENTER);
  g.noStroke();
  g.fill(8, 14, 26, 0.55 * a);
  g.rect(width / 2 - 320, height * 0.30 - 52, 640, GAME.msg.sub ? 104 : 76, 14);
  g.fill(255, 230, 140, a);
  g.textSize(42);
  g.textStyle(BOLD);
  g.text(GAME.msg.title, width / 2, height * 0.30);
  if (GAME.msg.sub) {
    g.textStyle(NORMAL);
    g.fill(225, 235, 250, a);
    g.textSize(16);
    g.text(GAME.msg.sub, width / 2, height * 0.30 + 34);
  }
  g.pop();
}

function drawHints(g, lines) {
  g.push();
  g.textAlign(CENTER, BOTTOM);
  g.noStroke();
  g.fill(8, 14, 26, 170);
  const w = 760;
  g.rect(width / 2 - w / 2, height - 36, w, 26, 8);
  g.fill(195, 210, 232);
  g.textSize(12.5);
  g.text(lines, width / 2, height - 16);
  g.pop();
}

function drawGameTitle(g) {
  g.push();
  g.textAlign(RIGHT, TOP);
  g.noStroke();
  g.fill(255, 255, 255, 235);
  g.textSize(34);
  g.textStyle(BOLD);
  g.text('SnowMaker & Defender', width - 26, 20);
  g.textStyle(NORMAL);
  g.fill(200, 218, 240);
  g.textSize(14);
  g.text('1) desenhe a silhueta com Bézier   2) revolucione   3) defenda!', width - 26, 60);
  g.pop();
}

function drawOverScreen(g) {
  g.push();
  g.noStroke();
  g.fill(10, 6, 8, 175);
  g.rect(0, 0, width, height);
  g.textAlign(CENTER, CENTER);
  g.fill(255, 150, 90);
  g.textSize(52);
  g.textStyle(BOLD);
  g.text('O BONECO DERRETEU! ☀', width / 2, height * 0.36);
  g.textStyle(NORMAL);
  g.fill(235, 240, 250);
  g.textSize(20);
  g.text('pontuação final: ' + GAME.score + '   ·   chegou à onda ' + Math.max(1, GAME.wave),
    width / 2, height * 0.46);
  g.fill(255, 217, 102);
  g.textSize(17);
  g.text('[ENTER] reconstruir o boneco e tentar de novo', width / 2, height * 0.56);
  g.pop();
}

function drawPauseOverlay(g) {
  g.push();
  g.noStroke();
  g.fill(6, 10, 20, 150);
  g.rect(0, 0, width, height);
  g.textAlign(CENTER, CENTER);
  g.fill(235, 242, 252);
  g.textSize(40);
  g.textStyle(BOLD);
  g.text('PAUSADO', width / 2, height / 2 - 14);
  g.textStyle(NORMAL);
  g.textSize(15);
  g.fill(200, 215, 235);
  g.text('[P] continuar', width / 2, height / 2 + 26);
  g.pop();
}

/* vinheta vermelha quando o boneco é atingido */
function drawHitFlash(g) {
  if (GAME.hitFlash <= 0) return;
  const a = 110 * GAME.hitFlash;
  g.push();
  g.noStroke();
  g.fill(255, 60, 40, a);
  g.rect(0, 0, width, 14);
  g.rect(0, height - 14, width, 14);
  g.rect(0, 0, 14, height);
  g.rect(width - 14, 0, 14, height);
  g.pop();
}

function drawHUD(g) {
  g.clear();

  if (GAME.state === 'BUILD') {
    drawGameTitle(g);
    editor.draw(g);
    drawHints(g, 'fora do painel — arrastar: orbitar a cena · roda do mouse: zoom');
    return;
  }

  drawHitFlash(g);
  drawHpBar(g);
  drawScore(g);
  drawCenterMessage(g);

  if (GAME.state === 'PLAY' && !GAME.paused) {
    drawCrosshair(g, mouseX, mouseY);
    drawHints(g,
      'clique/ESPAÇO: atirar · arrastar: orbitar · roda: zoom · ' +
      '[B] volumes de colisão · [Q] qualidade do céu · [P] pausa · [E] editor');
  }
  if (GAME.state === 'OVER') drawOverScreen(g);
  if (GAME.paused && GAME.state === 'PLAY') drawPauseOverlay(g);
}
