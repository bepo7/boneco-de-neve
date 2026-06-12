/* =====================================================================
 * test-math.js — testes da matemática pura (sem navegador)
 *
 * Rodar com:  node tests/test-math.js
 * (Os módulos exportam via module.exports apenas quando carregados no
 * Node; no navegador são scripts globais comuns.)
 * ===================================================================== */

'use strict';

const M = require('../js/mathutils.js');
const C = require('../js/collision.js');
const B = require('../js/bezier.js');

let passed = 0, failed = 0;

function ok(cond, name) {
  if (cond) { passed++; console.log('  ✓ ' + name); }
  else { failed++; console.error('  ✗ FALHOU: ' + name); }
}
function near(a, b, eps) { return Math.abs(a - b) <= (eps || 1e-9); }
function vnear(a, b, eps) {
  return near(a[0], b[0], eps || 1e-9) && near(a[1], b[1], eps || 1e-9) && near(a[2], b[2], eps || 1e-9);
}

/* ---------------- Rodrigues ---------------- */
console.log('Fórmula de Rodrigues');
{
  // 90° em torno de Z leva x̂ a ŷ (regra da mão direita)
  const R = M.rodrigues([0, 0, 1], Math.PI / 2);
  ok(vnear(M.mat3vec(R, [1, 0, 0]), [0, 1, 0], 1e-12), 'R(ẑ, 90°)·x̂ = ŷ');
  // a transposta desfaz a rotação
  ok(vnear(M.mat3tvec(R, M.mat3vec(R, [0.3, -0.7, 0.2])), [0.3, -0.7, 0.2], 1e-12),
    'Rᵀ·R = I (tvec desfaz vec)');
  // rotação preserva norma
  const v = [2, -3, 5];
  ok(near(M.v3len(M.mat3vec(R, v)), M.v3len(v), 1e-12), 'preserva o comprimento');
  // ângulo nulo → identidade
  ok(vnear(M.mat3vec(M.rodrigues([0.5, 0.5, 0.7], 0), v), v, 1e-12), 'θ=0 → identidade');
  // composição de muitas rotações continua ortonormal após renormalizar
  let A = M.mat3Ident();
  for (let i = 0; i < 500; i++) {
    A = M.mat3mul(M.rodrigues([Math.sin(i), Math.cos(i * 1.3), 0.4], 0.05), A);
  }
  A = M.mat3Orthonormalize(A);
  const c0 = [A[0], A[1], A[2]], c1 = [A[3], A[4], A[5]], c2 = [A[6], A[7], A[8]];
  ok(near(M.v3dot(c0, c1), 0, 1e-9) && near(M.v3len(c2), 1, 1e-9),
    'ortonormal após 500 composições + Gram–Schmidt');
}

/* ---------------- propriedade do arcball ---------------- */
console.log('Arcball (eixo = p0 × p1 leva p0 a p1)');
{
  const p0 = M.v3norm([0.3, 0.5, -0.8]);
  const p1 = M.v3norm([-0.2, 0.6, -0.75]);
  const axis = M.v3cross(p0, p1);
  const ang = Math.acos(Math.max(-1, Math.min(1, M.v3dot(p0, p1))));
  const R = M.rodrigues(axis, ang);
  ok(vnear(M.mat3vec(R, p0), p1, 1e-9), 'R·p0 = p1 (ponto "agarrado" segue o cursor)');
}

/* ---------------- câmera ---------------- */
console.log('Base da câmera / espaço de visão');
{
  const eye = [0, 0, 800], center = [0, 0, 0], up = [0, 1, 0];
  const rows = M.camRows(eye, center, up);
  // o centro olhado fica no eixo -Z do espaço de visão, à distância 800
  ok(vnear(M.viewPoint(rows, eye, center), [0, 0, -800], 1e-9), 'centro → (0,0,-dist)');
  const b = M.screenBasis(eye, center, up);
  ok(vnear(b.right, [1, 0, 0], 1e-12), 'direita da tela = +X (câmera padrão)');
  ok(vnear(b.upS, [0, -1, 0], 1e-12), 'cima da tela = -Y (mundo y-para-baixo)');
  ok(vnear(M.v3cross(b.right, b.upS), b.fw, 1e-12), 'base destra {right, upS, fw}');
}

/* ---------------- Bézier ---------------- */
console.log('Curvas de Bézier');
{
  const p0 = { x: 0, y: 0 }, p1 = { x: 10, y: 0 }, p2 = { x: 20, y: 10 }, p3 = { x: 30, y: 10 };
  ok(B.bezier3(p0, p1, p2, p3, 0).x === 0 && B.bezier3(p0, p1, p2, p3, 1).x === 30,
    'passa pelos extremos (t=0 e t=1)');
  // ponto médio conhecido: B(0.5) = (P0 + 3P1 + 3P2 + P3)/8
  const mid = B.bezier3(p0, p1, p2, p3, 0.5);
  ok(near(mid.x, (0 + 30 + 60 + 30) / 8) && near(mid.y, (0 + 0 + 30 + 10) / 8),
    'B(0.5) bate com a forma fechada');
  // derivada analítica ≈ diferença finita
  const t = 0.37, h = 1e-6;
  const d = B.bezier3Tangent(p0, p1, p2, p3, t);
  const a = B.bezier3(p0, p1, p2, p3, t + h), bb = B.bezier3(p0, p1, p2, p3, t - h);
  ok(near(d.x, (a.x - bb.x) / (2 * h), 1e-3) && near(d.y, (a.y - bb.y) / (2 * h), 1e-3),
    'tangente analítica ≈ diferenças finitas');
  // perfil padrão: amostras com normais unitárias apontando para fora
  const prof = new B.BezierProfile();
  const s = prof.samplePoints(26);
  ok(s.length === 79, '3 segmentos × 26 + 1 = 79 amostras sem duplicar emendas');
  ok(s.every(q => near(Math.hypot(q.nx, q.ny), 1, 1e-9)), 'normais 2D unitárias');
  const meanNx = s.reduce((acc, q) => acc + q.nx, 0) / s.length;
  ok(meanNx > 0, 'normais apontam para fora do eixo (em média)');
  ok(near(s[0].v, 0) && near(s[s.length - 1].v, 1, 1e-9), 'v percorre [0,1] por arco');
  // raio amostrado na altura da cintura é positivo e ≤ raio máximo
  const r = B.profileRadiusAtY(s, -200);
  ok(r > 0 && r <= Math.max(...s.map(q => q.x)) + 1e-9, 'profileRadiusAtY coerente');
}

/* ---------------- colisões ---------------- */
console.log('Volumes envolventes');
{
  ok(C.sphereSphere([0, 0, 0], 5, [8, 0, 0], 4), 'esferas que se tocam colidem');
  ok(!C.sphereSphere([0, 0, 0], 5, [10.1, 0, 0], 5), 'esferas separadas não colidem');
  const min = [-10, -10, -10], max = [10, 10, 10];
  ok(C.sphereAABB([0, 0, 0], 1, min, max), 'esfera dentro do AABB');
  ok(C.sphereAABB([13, 0, 0], 4, min, max), 'esfera encostando na face');
  ok(!C.sphereAABB([13, 0, 0], 2.5, min, max), 'esfera afastada da face');
  // caso de canto: distância ao vértice (10,10,10) é √3·3 ≈ 5.196
  ok(C.sphereAABB([13, 13, 13], 5.2, min, max), 'esfera encostando no canto');
  ok(!C.sphereAABB([13, 13, 13], 5.1, min, max), 'esfera quase no canto não colide');
}

/* ---------------- balística ---------------- */
console.log('Lançamento balístico');
{
  const p = [600, -60, 0], alvo = [0, -200, 0], g = [0, 350, 0], T = 2.2;
  const v0 = M.solveBallistic(p, alvo, T, g);
  ok(vnear(M.ballisticPos(p, v0, g, T), alvo, 1e-9), 'projétil chega exatamente no alvo em t=T');
  // sobe antes de cair (vy inicial para cima = negativa) e cruza os muros
  ok(v0[1] < 0, 'velocidade inicial aponta para cima');
  const apexT = -v0[1] / g[1];
  const apexY = M.ballisticPos(p, v0, g, apexT)[1];
  ok(apexT > 0 && apexT < T && apexY < -160, 'ápice do arco passa por cima dos muros (y < -160)');
}

console.log('\n' + passed + ' passaram, ' + failed + ' falharam');
process.exit(failed ? 1 : 0);
