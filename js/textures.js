/* =====================================================================
 * textures.js — [CONCEITO: Texturização]
 *
 * Texturas geradas PROCEDURALMENTE com ruído de Perlin (noise() do p5)
 * no setup — nenhuma imagem externa é carregada, então o projeto roda
 * offline e sem servidor.
 *
 * Cada material tem:
 *   .color — mapa de cor (albedo)
 *   .bump  — mapa de ALTURA (canal R) usado pelo bump mapping no shader
 *
 * Usamos textureWrap(MIRROR): o espelhamento esconde as emendas do
 * ruído (que não é tileável) quando a UV é repetida pelo uUVScale.
 * ===================================================================== */

'use strict';

const TEX_SIZE = 256;

function makeImage(size, fn) {
  const img = createImage(size, size);
  img.loadPixels();
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const [r, g, b] = fn(x, y);
      const i = 4 * (y * size + x);
      img.pixels[i] = r;
      img.pixels[i + 1] = g;
      img.pixels[i + 2] = b;
      img.pixels[i + 3] = 255;
    }
  }
  img.updatePixels();
  return img;
}

/* ---------- NEVE: branco azulado + granulação ---------- */
function makeSnowTextures() {
  const color = makeImage(TEX_SIZE, (x, y) => {
    const n = noise(x * 0.035, y * 0.035);            // manchas largas
    const fine = noise(x * 0.4, y * 0.4, 7.7);        // grão fino
    let v = 232 + 18 * n + 8 * fine;
    // cristais que faíscam: pontos raros mais claros
    if (noise(x * 0.9, y * 0.9, 31.3) > 0.78) v += 14;
    const b = Math.min(255, v + 6);                   // leve tom azulado
    v = Math.min(255, v);
    return [v - 6, v, b];
  });

  const bump = makeImage(TEX_SIZE, (x, y) => {
    const n = 0.65 * noise(x * 0.05, y * 0.05)
            + 0.35 * noise(x * 0.32, y * 0.32, 3.1);
    const v = Math.floor(255 * n);
    return [v, v, v];
  });

  return { color, bump };
}

/* ---------- PEDRA: fiadas de blocos com argamassa ---------- */
function makeStoneTextures() {
  const ROW_H = 32, MORTAR = 3;

  // Para cada pixel, identifica o bloco (linha + deslocamento alternado)
  function blockInfo(x, y) {
    const row = Math.floor(y / ROW_H);
    const offset = (row % 2) * 32;
    const BLOCK_W = 64;
    const col = Math.floor((x + offset) / BLOCK_W);
    const lx = (x + offset) % BLOCK_W;
    const ly = y % ROW_H;
    const inMortar = lx < MORTAR || ly < MORTAR;
    return { row, col, inMortar };
  }

  const color = makeImage(TEX_SIZE, (x, y) => {
    const { row, col, inMortar } = blockInfo(x, y);
    if (inMortar) return [58, 60, 66];
    const idn = noise(col * 13.37, row * 7.77);       // tom por bloco
    const n = noise(x * 0.13, y * 0.13, 11.1);        // variação interna
    const v = 108 + 52 * idn + 22 * n;
    return [v, v * 1.02, v * 1.08];                   // cinza azulado
  });

  const bump = makeImage(TEX_SIZE, (x, y) => {
    const { inMortar } = blockInfo(x, y);
    const n = noise(x * 0.1, y * 0.1, 5.5);
    const v = inMortar ? 30 : Math.floor(255 * (0.5 + 0.45 * n));
    return [v, v, v];
  });

  return { color, bump };
}

/* Textura neutra (1 pixel cinza) para materiais lisos */
function makeFlatTextures() {
  const color = makeImage(4, () => [255, 255, 255]);
  const bump = makeImage(4, () => [128, 128, 128]);
  return { color, bump };
}

function createAllTextures() {
  return {
    snow: makeSnowTextures(),
    stone: makeStoneTextures(),
    flat: makeFlatTextures(),
  };
}
