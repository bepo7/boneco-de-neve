/* =====================================================================
 * collision.js — [CONCEITO: Interseção e Volumes Envolventes]
 *
 * Testes de colisão usados na mecânica do jogo:
 *  - Esfera × Esfera  (bolas de neve × bolas de fogo / boneco)
 *  - Esfera × AABB    (bolas de neve × corpo dos canhões)
 * Volumes envolventes podem ser visualizados no jogo com a tecla B.
 * ===================================================================== */

'use strict';

/* Esfera (c1,r1) × Esfera (c2,r2): comparamos a DISTÂNCIA AO QUADRADO
 * com (r1+r2)² para evitar a raiz quadrada (mais barato). */
function sphereSphere(c1, r1, c2, r2) {
  const dx = c1[0] - c2[0];
  const dy = c1[1] - c2[1];
  const dz = c1[2] - c2[2];
  const rr = r1 + r2;
  return dx * dx + dy * dy + dz * dz <= rr * rr;
}

/* Ponto do AABB [min,max] mais próximo de p (clamp por eixo). */
function closestPointAABB(p, min, max) {
  return [
    Math.max(min[0], Math.min(p[0], max[0])),
    Math.max(min[1], Math.min(p[1], max[1])),
    Math.max(min[2], Math.min(p[2], max[2])),
  ];
}

/* Esfera (c,r) × AABB [min,max]: a esfera colide se o ponto do AABB
 * mais próximo do centro está a uma distância ≤ r. */
function sphereAABB(c, r, min, max) {
  const q = closestPointAABB(c, min, max);
  const dx = c[0] - q[0];
  const dy = c[1] - q[1];
  const dz = c[2] - q[2];
  return dx * dx + dy * dy + dz * dz <= r * r;
}

/* AABB de um canhão centrado em (x, y, z) com meias-dimensões h. */
function aabbAt(center, half) {
  return {
    min: [center[0] - half[0], center[1] - half[1], center[2] - half[2]],
    max: [center[0] + half[0], center[1] + half[1], center[2] + half[2]],
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { sphereSphere, closestPointAABB, sphereAABB, aabbAt };
}
