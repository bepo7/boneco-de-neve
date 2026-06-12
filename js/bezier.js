/* =====================================================================
 * bezier.js — [CONCEITO: Curvas Paramétricas]
 *
 * Curva de Bézier CÚBICA avaliada pelos polinômios de Bernstein:
 *   B(t)  = (1−t)³P0 + 3(1−t)²t·P1 + 3(1−t)t²·P2 + t³·P3
 * e sua derivada analítica (usada para calcular as NORMAIS exatas
 * da superfície de revolução, sem aproximação numérica):
 *   B'(t) = 3(1−t)²(P1−P0) + 6(1−t)t(P2−P1) + 3t²(P3−P2)
 *
 * O perfil do boneco é uma poligonal de 3 segmentos cúbicos (10 pontos
 * de controle, com C0 nas junções): cabeça, tronco e base.
 * Coordenadas do perfil em unidades do MUNDO: x = raio (≥ 0),
 * y = altura (0 no chão, negativo para cima — convenção do projeto).
 * ===================================================================== */

'use strict';

function bezier3(p0, p1, p2, p3, t) {
  const u = 1 - t;
  const b0 = u * u * u;
  const b1 = 3 * u * u * t;
  const b2 = 3 * u * t * t;
  const b3 = t * t * t;
  return {
    x: b0 * p0.x + b1 * p1.x + b2 * p2.x + b3 * p3.x,
    y: b0 * p0.y + b1 * p1.y + b2 * p2.y + b3 * p3.y,
  };
}

function bezier3Tangent(p0, p1, p2, p3, t) {
  const u = 1 - t;
  const c0 = 3 * u * u;
  const c1 = 6 * u * t;
  const c2 = 3 * t * t;
  return {
    x: c0 * (p1.x - p0.x) + c1 * (p2.x - p1.x) + c2 * (p3.x - p2.x),
    y: c0 * (p1.y - p0.y) + c1 * (p2.y - p1.y) + c2 * (p3.y - p2.y),
  };
}

/* ---------- Presets de silhueta (10 pontos: P0..P9) ----------
 * Âncoras: P0, P3, P6, P9 — a curva PASSA por elas.
 * Alças:   demais pontos — controlam a forma.
 * Do topo da cabeça (y ≈ −516) até a base no chão (y ≈ 0). */
const PRESET_CLASSICO = [
  { x: 6, y: -516 },  // P0 topo (quase no eixo)
  { x: 78, y: -518 }, // P1
  { x: 92, y: -432 }, // P2
  { x: 64, y: -376 }, // P3 âncora: pescoço
  { x: 132, y: -360 },// P4
  { x: 136, y: -212 },// P5
  { x: 82, y: -184 }, // P6 âncora: cintura
  { x: 190, y: -160 },// P7
  { x: 196, y: -36 }, // P8
  { x: 140, y: -2 },  // P9 base no chão
];

function presetTransform(sx, sy) {
  return PRESET_CLASSICO.map(p => ({
    x: Math.min(256, Math.max(3, p.x * sx)),
    y: Math.max(-520, p.y * sy),
  }));
}

const PRESETS = {
  classico: () => PRESET_CLASSICO.map(p => ({ x: p.x, y: p.y })),
  esguio: () => presetTransform(0.72, 1.0),
  rechonchudo: () => presetTransform(1.28, 0.86),
};

/* ---------- Perfil completo (3 segmentos emendados) ---------- */
class BezierProfile {
  constructor(points) {
    this.pts = points || PRESETS.classico();
  }

  reset(name) {
    this.pts = (PRESETS[name] || PRESETS.classico)();
  }

  /* Os 3 segmentos compartilham as âncoras P3 e P6 (continuidade C0). */
  segments() {
    const p = this.pts;
    return [
      [p[0], p[1], p[2], p[3]],
      [p[3], p[4], p[5], p[6]],
      [p[6], p[7], p[8], p[9]],
    ];
  }

  /* Amostra o perfil com `perSeg` pontos por segmento, devolvendo:
   *   { x, y, nx, ny, v }
   * onde (nx,ny) é a normal 2D unitária APONTANDO PARA FORA do eixo
   * (rotação de -90° da tangente: n = (dy, -dx) normalizado) e
   * v é a coordenada de textura por comprimento de arco acumulado. */
  samplePoints(perSeg) {
    perSeg = perSeg || 26;
    const segs = this.segments();
    const out = [];
    for (let s = 0; s < segs.length; s++) {
      const [a, b, c, d] = segs[s];
      const start = s === 0 ? 0 : 1; // evita duplicar o ponto da emenda
      for (let i = start; i <= perSeg; i++) {
        const t = i / perSeg;
        const p = bezier3(a, b, c, d, t);
        let tg = bezier3Tangent(a, b, c, d, t);
        let tl = Math.hypot(tg.x, tg.y);
        if (tl < 1e-6) {
          // tangente degenerada (pontos de controle coincidentes):
          // usa diferença finita como reserva
          const p2 = bezier3(a, b, c, d, Math.min(1, t + 1e-3));
          tg = { x: p2.x - p.x, y: p2.y - p.y };
          tl = Math.hypot(tg.x, tg.y) || 1;
        }
        out.push({
          x: Math.max(2, p.x), // raio mínimo p/ evitar normal degenerada no eixo
          y: p.y,
          nx: tg.y / tl,
          ny: -tg.x / tl,
          v: 0, // preenchido abaixo
        });
      }
    }
    // Garante normais para fora (x>0 ⇒ componente radial deve ser ≥ 0
    // na média; se a curva foi desenhada de baixo para cima, inverte).
    let radial = 0;
    for (const q of out) radial += q.nx;
    if (radial < 0) for (const q of out) { q.nx = -q.nx; q.ny = -q.ny; }
    // Coordenada v por comprimento de arco (melhor distribuição de textura)
    let total = 0;
    for (let i = 1; i < out.length; i++) {
      total += Math.hypot(out[i].x - out[i - 1].x, out[i].y - out[i - 1].y);
    }
    let acc = 0;
    out[0].v = 0;
    for (let i = 1; i < out.length; i++) {
      acc += Math.hypot(out[i].x - out[i - 1].x, out[i].y - out[i - 1].y);
      out[i].v = total > 0 ? acc / total : 0;
    }
    return out;
  }
}

/* Raio do perfil em uma altura y: varre pares consecutivos de amostras
 * que cruzam y e devolve o MAIOR x interpolado (silhueta externa).
 * Robusto mesmo se o usuário desenhar curvas em "S". */
function profileRadiusAtY(samples, y) {
  let best = 0;
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1], b = samples[i];
    const lo = Math.min(a.y, b.y), hi = Math.max(a.y, b.y);
    if (y >= lo && y <= hi && hi - lo > 1e-9) {
      const t = (y - a.y) / (b.y - a.y);
      const x = a.x + (b.x - a.x) * t;
      if (x > best) best = x;
    }
  }
  return best;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { bezier3, bezier3Tangent, BezierProfile, PRESETS, profileRadiusAtY };
}
