/* =====================================================================
 * arcball.js — [CONCEITO: Câmera Arcball + Fórmula de Rodrigues]
 *
 * Em vez do orbitControl() pronto do p5, implementamos o arcball:
 *  1. Cada posição do mouse é projetada numa ESFERA VIRTUAL centrada
 *     na tela (se o cursor sai do disco, projeta na borda).
 *  2. Arrastar define dois pontos p0, p1 na esfera. A rotação que leva
 *     p0 a p1 tem eixo  k = p0 × p1  e ângulo  θ = acos(p0·p1).
 *  3. A matriz vem da FÓRMULA DE RODRIGUES (mathutils.rodrigues) e é
 *     COMPOSTA com a orientação acumulada: R ← R_inc · R.
 *
 * A rotação é aplicada ao MUNDO via applyMatrix() (transformação de
 * modelo), de modo que o ponto "agarrado" segue o cursor.
 * ===================================================================== */

'use strict';

class Arcball {
  constructor() {
    this.R = mat3Ident();   // orientação acumulada do mundo (mat3 column-major)
    this.zoom = 1.0;
    this.dragging = false;
    this._p0 = null;
    this._dragCount = 0;
  }

  /* Projeta (mx,my) da tela na esfera virtual.
   * Base de TELA destra {right, upS, fw} (ver mathutils.screenBasis):
   * x cresce para a direita, y para CIMA na tela, z = fw aponta para
   * DENTRO da tela — por isso o ponto visível da esfera tem z NEGATIVO. */
  _toSphere(mx, my, w, h) {
    const rad = 0.46 * Math.min(w, h);
    let x = (mx - w / 2) / rad;
    let y = (h / 2 - my) / rad;
    const d2 = x * x + y * y;
    let z;
    if (d2 <= 1) {
      z = -Math.sqrt(1 - d2);          // dentro do disco: ponto na esfera
    } else {
      const d = Math.sqrt(d2);         // fora: projeta na borda (z = 0)
      x /= d; y /= d; z = 0;
    }
    return [x, y, z];
  }

  startDrag(mx, my, w, h) {
    this.dragging = true;
    this._p0 = this._toSphere(mx, my, w, h);
  }

  /* basis = screenBasis(eye, center) da câmera FIXA (sem o arcball):
   * converte o eixo de rotação das coordenadas de tela para o mundo. */
  drag(mx, my, w, h, basis) {
    if (!this.dragging || !this._p0) return;
    const p1 = this._toSphere(mx, my, w, h);
    const axisScreen = v3cross(this._p0, p1);
    const dotP = clampNum(v3dot(this._p0, p1), -1, 1);
    const ang = Math.acos(dotP);
    if (v3len(axisScreen) > 1e-6 && ang > 1e-5) {
      // eixo de tela -> eixo no mundo (combinação da base da câmera)
      const axisWorld = v3add(
        v3add(v3scale(basis.right, axisScreen[0]), v3scale(basis.upS, axisScreen[1])),
        v3scale(basis.fw, axisScreen[2])
      );
      this.R = mat3mul(rodrigues(axisWorld, ang), this.R);
      if (++this._dragCount % 240 === 0) {
        this.R = mat3Orthonormalize(this.R);   // contém o erro numérico
      }
    }
    this._p0 = p1;
  }

  endDrag() {
    this.dragging = false;
    this._p0 = null;
  }

  /* Giro automático em torno do eixo VERTICAL do modelo (usado na fase
   * de construção): multiplicar PELA DIREITA gira o mundo em torno do
   * eixo Y dele mesmo, qualquer que seja a orientação atual. */
  autoSpin(dt) {
    this.R = mat3mul(this.R, rodrigues([0, 1, 0], 0.12 * dt));
  }

  changeZoom(delta) {
    this.zoom = clampNum(this.zoom * (delta > 0 ? 1.08 : 1 / 1.08), 0.45, 2.2);
  }

  /* Aplica a orientação acumulada à cena (16 valores column-major). */
  applyToScene() {
    applyMatrix(...mat3ToMat4Args(this.R));
  }

  /* Leva um vetor/ponto do espaço do MUNDO da câmera para o espaço do
   * MODELO (R é rotação pura, então a inversa é a transposta). */
  invRotate(v) { return mat3tvec(this.R, v); }
  rotate(v) { return mat3vec(this.R, v); }
}
