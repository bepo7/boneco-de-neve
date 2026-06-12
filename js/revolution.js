/* =====================================================================
 * revolution.js — [CONCEITO: Malhas e Superfícies de Revolução]
 *
 * Converte o perfil 2D (amostras da Bézier, com normais analíticas)
 * em uma MALHA 3D girando-o em torno do eixo Y:
 *
 *   P(t, θ) = ( x(t)·cosθ,  y(t),  x(t)·sinθ )
 *   N(t, θ) = ( nx(t)·cosθ, ny(t), nx(t)·sinθ )
 *
 * onde (nx, ny) é a normal 2D do perfil (rotação de -90° da tangente
 * da Bézier — ver bezier.js). Os vértices são emitidos em faixas de
 * TRIANGLE_STRIP com UV (θ/2π, comprimento de arco), e o p5 retém a
 * geometria na GPU via buildGeometry().
 *
 * O boneco NÃO usa sphere(): toda a casca vem desta revolução.
 * Até os cones do projeto (telhados, nariz de cenoura) saem daqui.
 * ===================================================================== */

'use strict';

function buildRevolutionGeometry(samples, radialSegs) {
  radialSegs = radialSegs || 56;

  // pré-calcula senos/cossenos do anel (inclui a "costura" duplicada
  // em θ=2π para a textura fechar sem rasgo)
  const cosA = [], sinA = [];
  for (let j = 0; j <= radialSegs; j++) {
    const th = (j / radialSegs) * TWO_PI;
    cosA.push(Math.cos(th));
    sinA.push(Math.sin(th));
  }

  return buildGeometry(() => {
    // ---- casca: uma faixa de triângulos por par de anéis vizinhos ----
    for (let i = 0; i < samples.length - 1; i++) {
      const a = samples[i], b = samples[i + 1];
      beginShape(TRIANGLE_STRIP);
      for (let j = 0; j <= radialSegs; j++) {
        const u = j / radialSegs;
        normal(a.nx * cosA[j], a.ny, a.nx * sinA[j]);
        vertex(a.x * cosA[j], a.y, a.x * sinA[j], u, a.v);
        normal(b.nx * cosA[j], b.ny, b.nx * sinA[j]);
        vertex(b.x * cosA[j], b.y, b.x * sinA[j], u, b.v);
      }
      endShape();
    }

    // ---- tampas (leques) quando o perfil não encosta no eixo ----
    const top = samples[0];
    if (top.x > 3) {
      beginShape(TRIANGLE_FAN);
      normal(0, -1, 0);                       // topo aponta para cima (-Y)
      vertex(0, top.y, 0, 0.5, 0.5);
      for (let j = 0; j <= radialSegs; j++) {
        normal(0, -1, 0);
        vertex(top.x * cosA[j], top.y, top.x * sinA[j],
               0.5 + 0.5 * cosA[j], 0.5 + 0.5 * sinA[j]);
      }
      endShape();
    }
    const bot = samples[samples.length - 1];
    if (bot.x > 3) {
      beginShape(TRIANGLE_FAN);
      normal(0, 1, 0);                        // base aponta para baixo (+Y)
      vertex(0, bot.y, 0, 0.5, 0.5);
      for (let j = radialSegs; j >= 0; j--) {
        normal(0, 1, 0);
        vertex(bot.x * cosA[j], bot.y, bot.x * sinA[j],
               0.5 + 0.5 * cosA[j], 0.5 + 0.5 * sinA[j]);
      }
      endShape();
    }
  });
}

/* Estatísticas do perfil usadas pelo jogo: altura, raio máximo e o
 * VOLUME ENVOLVENTE (esfera) do boneco para a colisão com bolas de fogo. */
function computeProfileStats(samples) {
  let minY = 0, maxR = 0;
  for (const s of samples) {
    if (s.y < minY) minY = s.y;
    if (s.x > maxR) maxR = s.x;
  }
  const height = -minY;
  return {
    samples,
    minY,
    maxR,
    height,
    boundCenter: [0, minY * 0.5, 0],
    boundRadius: Math.max(maxR, height * 0.5) * 0.98,
  };
}

/* Cone unitário (raio 1, altura 1, ápice PARA CIMA em y=-1) gerado pela
 * NOSSA revolução — evita depender da orientação do cone() do p5.
 * Use com: push(); scale(r, h, r); model(CONE_UNIT); pop();
 * (o uNormalMatrix corrige as normais sob escala não uniforme). */
function buildUnitCone(radialSegs) {
  const k = Math.hypot(1, 1); // normal do flanco de um cone 45°: (h, r)/|.|
  const samples = [
    { x: 0.02, y: -1, nx: 1 / k, ny: -1 / k, v: 0 },
    { x: 1.0, y: 0, nx: 1 / k, ny: -1 / k, v: 1 },
  ];
  return buildRevolutionGeometry(samples, radialSegs || 24);
}
