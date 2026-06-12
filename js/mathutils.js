/* =====================================================================
 * mathutils.js — Álgebra linear feita "na mão" (sem bibliotecas prontas)
 *
 * CONVENÇÕES DO PROJETO
 *  - Espaço do mundo/modelo: castelo na origem, chão em y = 0.
 *    Como no p5.js o eixo Y da tela cresce PARA BAIXO, o "para cima"
 *    do nosso mundo é -Y. (Tudo que sobe tem y negativo.)
 *  - vec3: array [x, y, z].
 *  - mat3: array de 9 números em ordem COLUMN-MAJOR (padrão WebGL):
 *        m[coluna*3 + linha]
 *    Assim a matriz pode ser despejada direto em applyMatrix()/uniforms.
 * ===================================================================== */

'use strict';

/* ---------- vec3 básicos ---------- */
function v3(x, y, z) { return [x, y, z]; }
function v3add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function v3sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function v3scale(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
function v3dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function v3cross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}
function v3len(a) { return Math.sqrt(v3dot(a, a)); }
function v3norm(a) {
  const l = v3len(a);
  return l > 1e-9 ? v3scale(a, 1 / l) : [0, 0, 0];
}
function v3lerp(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function clampNum(x, a, b) { return x < a ? a : (x > b ? b : x); }
function lerpNum(a, b, t) { return a + (b - a) * t; }

/* ---------- mat3 (column-major) ---------- */
function mat3Ident() { return [1, 0, 0, 0, 1, 0, 0, 0, 1]; }

/* v' = M * v */
function mat3vec(m, v) {
  return [
    m[0] * v[0] + m[3] * v[1] + m[6] * v[2],
    m[1] * v[0] + m[4] * v[1] + m[7] * v[2],
    m[2] * v[0] + m[5] * v[1] + m[8] * v[2],
  ];
}

/* v' = M^T * v  (para rotações, M^T = M^-1 — inversa de graça) */
function mat3tvec(m, v) {
  return [
    m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
    m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
    m[6] * v[0] + m[7] * v[1] + m[8] * v[2],
  ];
}

/* C = A * B */
function mat3mul(a, b) {
  const out = new Array(9);
  for (let c = 0; c < 3; c++) {
    for (let r = 0; r < 3; r++) {
      out[c * 3 + r] =
        a[0 * 3 + r] * b[c * 3 + 0] +
        a[1 * 3 + r] * b[c * 3 + 1] +
        a[2 * 3 + r] * b[c * 3 + 2];
    }
  }
  return out;
}

/* =====================================================================
 * [CONCEITO: Fórmula de Rodrigues]
 * Rotação de ângulo `ang` (rad) em torno do eixo unitário k:
 *     R = I + sin(θ)·K + (1 − cos(θ))·K²
 * onde K é a matriz antissimétrica de produto vetorial de k.
 * Abaixo, os 9 termos expandidos analiticamente.
 * ===================================================================== */
function rodrigues(axis, ang) {
  const k = v3norm(axis);
  const kx = k[0], ky = k[1], kz = k[2];
  const c = Math.cos(ang), s = Math.sin(ang), t = 1 - c;
  // R[linha][coluna] guardado em column-major: m[col*3 + lin]
  return [
    // coluna 0
    c + kx * kx * t,
    ky * kx * t + kz * s,
    kz * kx * t - ky * s,
    // coluna 1
    kx * ky * t - kz * s,
    c + ky * ky * t,
    kz * ky * t + kx * s,
    // coluna 2
    kx * kz * t + ky * s,
    ky * kz * t - kx * s,
    c + kz * kz * t,
  ];
}

/* Reortonormaliza (Gram–Schmidt) para conter o erro numérico acumulado
 * depois de muitas composições de rotação no arcball. */
function mat3Orthonormalize(m) {
  let c0 = v3norm([m[0], m[1], m[2]]);
  let c1 = [m[3], m[4], m[5]];
  c1 = v3norm(v3sub(c1, v3scale(c0, v3dot(c0, c1))));
  const c2 = v3cross(c0, c1);
  return [c0[0], c0[1], c0[2], c1[0], c1[1], c1[2], c2[0], c2[1], c2[2]];
}

/* mat3 → 16 valores column-major para o applyMatrix() do p5 (WEBGL). */
function mat3ToMat4Args(m) {
  return [
    m[0], m[1], m[2], 0,
    m[3], m[4], m[5], 0,
    m[6], m[7], m[8], 0,
    0, 0, 0, 1,
  ];
}

/* =====================================================================
 * [CONCEITO: Câmera / espaço de visão]
 * Base da câmera no estilo lookAt (mesma convenção do uModelViewMatrix
 * que o p5 monta). Usada para levar luzes do espaço do modelo para o
 * espaço de visão dentro do shader de Phong.
 *   zc aponta da cena PARA o olho; v_view = [x·v, y·v, z·v] - olho.
 * ===================================================================== */
function camRows(eye, center, upHint) {
  const zc = v3norm(v3sub(eye, center));
  const xc = v3norm(v3cross(upHint, zc));
  const yc = v3cross(zc, xc);
  return { x: xc, y: yc, z: zc };
}
function viewVec(rows, v) {
  return [v3dot(rows.x, v), v3dot(rows.y, v), v3dot(rows.z, v)];
}
function viewPoint(rows, eye, p) {
  return viewVec(rows, v3sub(p, eye));
}

/* =====================================================================
 * Base "de tela" da câmera no mundo do p5 (y da tela para baixo).
 * Verificação com a câmera padrão (olho em +Z olhando -Z, up (0,1,0)):
 *   fw=(0,0,-1); right=fw×up=(1,0,0) → direita da tela ✓
 *   upS=fw×right=(0,-1,0) → "cima" da tela (porque -Y é cima) ✓
 * Forma uma base ortonormal DESTRA {right, upS, fw}.
 * ===================================================================== */
function screenBasis(eye, center, upHint) {
  const fw = v3norm(v3sub(center, eye));
  const right = v3norm(v3cross(fw, upHint));
  const upS = v3cross(fw, right);
  return { fw, right, upS };
}

/* =====================================================================
 * [CONCEITO: Física do projétil]
 * Lançamento balístico: dado ponto de partida p, alvo, tempo de voo T e
 * gravidade g (vetor), resolve a velocidade inicial em forma fechada:
 *   alvo = p + v0·T + ½·g·T²   ⇒   v0 = (alvo − p − ½·g·T²) / T
 * ===================================================================== */
function solveBallistic(p, target, T, g) {
  const d = v3sub(target, p);
  return [
    (d[0] - 0.5 * g[0] * T * T) / T,
    (d[1] - 0.5 * g[1] * T * T) / T,
    (d[2] - 0.5 * g[2] * T * T) / T,
  ];
}

/* Posição analítica no tempo t (usada nos testes). */
function ballisticPos(p, v0, g, t) {
  return [
    p[0] + v0[0] * t + 0.5 * g[0] * t * t,
    p[1] + v0[1] * t + 0.5 * g[1] * t * t,
    p[2] + v0[2] * t + 0.5 * g[2] * t * t,
  ];
}

/* Export para os testes em Node (no navegador, `module` não existe). */
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    v3, v3add, v3sub, v3scale, v3dot, v3cross, v3len, v3norm, v3lerp,
    clampNum, lerpNum,
    mat3Ident, mat3vec, mat3tvec, mat3mul, rodrigues,
    mat3Orthonormalize, mat3ToMat4Args,
    camRows, viewVec, viewPoint, screenBasis,
    solveBallistic, ballisticPos,
  };
}
