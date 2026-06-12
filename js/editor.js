/* =====================================================================
 * editor.js — Fase de CONSTRUÇÃO: editor da silhueta do boneco
 *
 * Painel 2D onde o jogador arrasta os 10 pontos de controle dos três
 * segmentos de Bézier que definem o perfil. A cada ajuste, a malha 3D
 * é regenerada pela superfície de revolução (preview ao vivo atrás).
 *
 * Coordenadas do MODELO no painel: x = raio (eixo no centro, com a
 * silhueta espelhada), y = altura (0 = chão, negativo para cima).
 * ===================================================================== */

'use strict';

const ANCHOR_IDX = [0, 3, 6, 9];

class ProfileEditor {
  constructor(profile) {
    this.profile = profile;
    this.dragIdx = -1;
    this.hoverIdx = -1;
    this._lastRegen = 0;
    this.layout();
  }

  /* Posição/escala do painel recalculadas no resize */
  layout() {
    this.s = clampNum((height - 230) / 560, 0.42, 0.95);
    this.halfW = 285 * this.s;
    this.px = 22;
    this.py = 64;
    this.pw = 2 * this.halfW + 36;
    this.ph = 545 * this.s + 96;
    this.cx = this.px + this.pw / 2;   // eixo de revolução na tela
    this.y0 = this.py + 58;            // tela de y modelo = -530
  }

  modelToScreen(p) {
    return [this.cx + p.x * this.s, this.y0 + (p.y + 530) * this.s];
  }

  screenToModel(mx, my) {
    return {
      x: clampNum((mx - this.cx) / this.s, 3, 256),
      y: clampNum((my - this.y0) / this.s - 530, -522, 0),
    };
  }

  inside(mx, my) {
    return mx >= this.px && mx <= this.px + this.pw &&
           my >= this.py && my <= this.py + this.ph;
  }

  _pick(mx, my) {
    let best = -1, bestD = 16;
    this.profile.pts.forEach((p, i) => {
      const [sx, sy] = this.modelToScreen(p);
      const d = Math.hypot(mx - sx, my - sy);
      if (d < bestD) { bestD = d; best = i; }
    });
    return best;
  }

  /* devolve true se o clique foi consumido pelo painel */
  press(mx, my) {
    if (!this.inside(mx, my)) return false;
    this.dragIdx = this._pick(mx, my);
    return true;
  }

  drag(mx, my) {
    if (this.dragIdx < 0) return;
    const m = this.screenToModel(mx, my);
    const p = this.profile.pts[this.dragIdx];
    p.x = m.x;
    p.y = m.y;
    // preview ao vivo: regenera a malha no máximo ~7x por segundo
    if (millis() - this._lastRegen > 140) {
      this._lastRegen = millis();
      rebuildSnowman();
    }
  }

  release() {
    if (this.dragIdx >= 0) rebuildSnowman();
    this.dragIdx = -1;
  }

  /* ---------------- desenho do painel (na camada HUD 2D) ------------- */
  draw(g) {
    this.hoverIdx = this.dragIdx >= 0 ? this.dragIdx : this._pick(mouseX, mouseY);
    const pts = this.profile.pts;

    g.push();

    // moldura
    g.noStroke();
    g.fill(8, 14, 26, 215);
    g.rect(this.px, this.py, this.pw, this.ph, 14);
    g.stroke(130, 170, 230, 90);
    g.noFill();
    g.rect(this.px, this.py, this.pw, this.ph, 14);

    // título do painel
    g.noStroke();
    g.fill(255, 217, 102);
    g.textAlign(LEFT, TOP);
    g.textSize(15);
    g.text('EDITOR DE SILHUETA — Bézier cúbica (3 segmentos)', this.px + 16, this.py + 14);
    g.fill(170, 195, 225);
    g.textSize(11.5);
    g.text('arraste os pontos · quadrados = âncoras · círculos = alças',
      this.px + 16, this.py + 34);

    // grade (a cada 100 unidades do modelo)
    g.stroke(255, 255, 255, 14);
    g.strokeWeight(1);
    for (let gy = 0; gy >= -500; gy -= 100) {
      const [, sy] = this.modelToScreen({ x: 0, y: gy });
      g.line(this.px + 12, sy, this.px + this.pw - 12, sy);
    }
    // eixo de revolução
    g.stroke(255, 255, 255, 60);
    g.drawingContext.setLineDash([5, 5]);
    g.line(this.cx, this.py + 52, this.cx, this.py + this.ph - 40);
    g.drawingContext.setLineDash([]);
    // linha do chão
    const [, syGround] = this.modelToScreen({ x: 0, y: 0 });
    g.stroke(180, 220, 255, 70);
    g.line(this.px + 12, syGround, this.px + this.pw - 12, syGround);

    // silhueta preenchida (curva + espelho)
    const samples = this.profile.samplePoints(22);
    g.noStroke();
    g.fill(185, 220, 255, 30);
    g.beginShape();
    for (const q of samples) {
      const [sx, sy] = this.modelToScreen(q);
      g.vertex(sx, sy);
    }
    for (let i = samples.length - 1; i >= 0; i--) {
      const [sx, sy] = this.modelToScreen({ x: -samples[i].x, y: samples[i].y });
      g.vertex(sx, sy);
    }
    g.endShape(CLOSE);

    // curva principal e espelhada
    g.noFill();
    g.strokeWeight(2.5);
    g.stroke(125, 205, 255);
    g.beginShape();
    for (const q of samples) {
      const [sx, sy] = this.modelToScreen(q);
      g.vertex(sx, sy);
    }
    g.endShape();
    g.strokeWeight(1.2);
    g.stroke(125, 205, 255, 90);
    g.beginShape();
    for (const q of samples) {
      const [sx, sy] = this.modelToScreen({ x: -q.x, y: q.y });
      g.vertex(sx, sy);
    }
    g.endShape();

    // polígono de controle (âncora ↔ alça)
    g.stroke(255, 255, 255, 55);
    g.strokeWeight(1);
    g.drawingContext.setLineDash([3, 4]);
    const links = [[0, 1], [2, 3], [3, 4], [5, 6], [6, 7], [8, 9]];
    for (const [a, b] of links) {
      const [ax, ay] = this.modelToScreen(pts[a]);
      const [bx, by] = this.modelToScreen(pts[b]);
      g.line(ax, ay, bx, by);
    }
    g.drawingContext.setLineDash([]);

    // pontos de controle
    pts.forEach((p, i) => {
      const [sx, sy] = this.modelToScreen(p);
      const isAnchor = ANCHOR_IDX.includes(i);
      const hot = i === this.hoverIdx;
      const r = hot ? 9 : 6.5;
      g.stroke(20, 26, 40);
      g.strokeWeight(1.5);
      if (isAnchor) {
        g.fill(hot ? 255 : 235, 217 - (hot ? 0 : 20), 102);
        g.rectMode(CENTER);
        g.rect(sx, sy, r * 2, r * 2, 2.5);
        g.rectMode(CORNER);
      } else {
        g.fill(140, hot ? 255 : 226, 150);
        g.circle(sx, sy, r * 2);
      }
      g.noStroke();
      g.fill(255, 255, 255, 130);
      g.textSize(10);
      g.textAlign(LEFT, CENTER);
      g.text('P' + i, sx + 11, sy);
    });

    // rodapé com atalhos
    g.fill(210, 225, 245);
    g.textAlign(CENTER, BOTTOM);
    g.textSize(12.5);
    g.text('[1] clássico   [2] esguio   [3] rechonchudo',
      this.px + this.pw / 2, this.py + this.ph - 26);
    g.fill(255, 217, 102);
    g.textSize(14);
    g.text('[ENTER] construir o boneco e DEFENDER!',
      this.px + this.pw / 2, this.py + this.ph - 8);

    g.pop();
  }
}
