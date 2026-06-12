/* =====================================================================
 * castle.js — Cenário: castelo, boneco de neve, nevasca e materiais
 *
 * [CONCEITO: Transformações Hierárquicas] — todo o cenário é montado
 * com push()/translate()/rotate()/scale()/pop() aninhados (torres,
 * ameias, braços do boneco com "galho filho", bandeiras, lampião).
 *
 * [CONCEITO: Iluminação/Materiais] — nada usa o material padrão:
 * bindPhong() ativa o NOSSO shader e envia os uniforms de material
 * + as luzes do frame (sol direcional e luz pontual com atenuação).
 * ===================================================================== */

'use strict';

/* ---------------- materiais ---------------- */
const MAT = {
  snow:    { tex: 'snow', base: [0.96, 0.97, 1.00], useMap: 0.85, uvScale: 6,  bump: 1.0, shininess: 28, spec: 0.55, glint: 1 },
  ground:  { tex: 'snow', base: [0.94, 0.96, 1.00], useMap: 0.9,  uvScale: 14, bump: 0.8, shininess: 22, spec: 0.35, glint: 1 },
  stone:   { tex: 'stone', base: [0.64, 0.68, 0.74], useMap: 0.92, uvScale: 3, bump: 1.3, shininess: 12, spec: 0.12 },
  roof:    { base: [0.30, 0.38, 0.54], shininess: 40, spec: 0.35 },
  wood:    { base: [0.42, 0.29, 0.17], shininess: 8,  spec: 0.08 },
  coal:    { base: [0.10, 0.11, 0.12], shininess: 60, spec: 0.50 },
  carrot:  { base: [0.89, 0.46, 0.11], shininess: 20, spec: 0.25 },
  felt:    { base: [0.15, 0.16, 0.20], shininess: 16, spec: 0.18 },
  band:    { base: [0.66, 0.16, 0.16], shininess: 30, spec: 0.30 },
  metal:   { base: [0.23, 0.25, 0.29], shininess: 90, spec: 0.80 },
  fire:    { base: [1.00, 0.45, 0.10], shininess: 8,  spec: 0.0, emissive: [0.95, 0.38, 0.06] },
  snowball:{ tex: 'snow', base: [0.97, 0.98, 1.00], useMap: 0.7, uvScale: 2, bump: 0.9, shininess: 30, spec: 0.5, glint: 1 },
};

/* Ativa o shader de Phong com um material + estado de luz do frame.
 * `extra` permite sobrescrever emissive/alpha/melt por objeto. */
function bindPhong(mat, extra) {
  extra = extra || {};
  const t = TEX[mat.tex || 'flat'];
  shader(phongShader);
  phongShader.setUniform('uColorMap', t.color);
  phongShader.setUniform('uBumpMap', t.bump);
  phongShader.setUniform('uUseColorMap', mat.useMap || 0);
  phongShader.setUniform('uBaseColor', mat.base);
  phongShader.setUniform('uUVScale', mat.uvScale || 1);
  phongShader.setUniform('uBumpStrength', mat.bump || 0);
  phongShader.setUniform('uShininess', mat.shininess || 16);
  phongShader.setUniform('uSpecStrength', mat.spec !== undefined ? mat.spec : 0.3);
  phongShader.setUniform('uGlint', mat.glint || 0);
  phongShader.setUniform('uEmissive', extra.emissive || mat.emissive || [0, 0, 0]);
  phongShader.setUniform('uAlpha', extra.alpha !== undefined ? extra.alpha : 1);
  phongShader.setUniform('uMelt', extra.melt || 0);
  phongShader.setUniform('uSunDirView', FRAME.sunDirView);
  phongShader.setUniform('uSunColor', FRAME.sunColor);
  phongShader.setUniform('uAmbientColor', FRAME.ambient);
  phongShader.setUniform('uPointPosView', FRAME.pointPosView);
  phongShader.setUniform('uPointColor', FRAME.pointColor);
  phongShader.setUniform('uAttenuation', FRAME.attenuation);
  phongShader.setUniform('uFogColor', FRAME.fogColor);
  phongShader.setUniform('uFogNear', 1800.0);
  phongShader.setUniform('uFogFar', 4200.0);
}

/* ---------------- castelo ---------------- */
const CASTLE = { half: 380, wallH: 150, wallT: 26, towerR: 64, towerH: 260 };
const LANTERN_POS = [78, -100, 416];   // luz pontual ao lado do portão

function drawGround() {
  bindPhong(MAT.ground);
  push();
  translate(0, 6, 0);
  cylinder(1500, 12, 48, 1);   // topo do disco fica em y = 0
  pop();
}

/* Ameias no topo de um muro. O referencial atual deve estar no NÍVEL
 * DO CHÃO, no centro do muro, com o comprimento ao longo do eixo X. */
function drawMerlons(wallLen, skipGate) {
  const n = 9, step = (wallLen - 80) / (n - 1);
  for (let i = 0; i < n; i++) {
    const x = -wallLen / 2 + 40 + i * step;
    if (skipGate && Math.abs(x) < 100) continue;
    push();
    translate(x, -CASTLE.wallH - 17, 0);
    box(36, 34, CASTLE.wallT + 6);
    pop();
  }
}

function drawCastle(tSec) {
  const H = CASTLE.half, WH = CASTLE.wallH, WT = CASTLE.wallT;

  drawGround();

  bindPhong(MAT.stone);

  // ----- muros (norte sem portão; leste/oeste girados; sul com portão)
  push(); translate(0, 0, -H);
  push(); translate(0, -WH / 2, 0); box(2 * H, WH, WT); pop();
  drawMerlons(2 * H, false);
  pop();
  for (const s of [-1, 1]) {
    push(); translate(s * H, 0, 0); rotateY(HALF_PI);
    push(); translate(0, -WH / 2, 0); box(2 * H, WH, WT); pop();
    drawMerlons(2 * H, false);
    pop();
  }
  // muro sul: dois segmentos deixando o vão do portão (130 de largura)
  const segLen = (2 * H - 130) / 2;
  push(); translate(0, 0, H);
  push(); translate(-(65 + segLen / 2), -WH / 2, 0); box(segLen, WH, WT); pop();
  push(); translate(65 + segLen / 2, -WH / 2, 0); box(segLen, WH, WT); pop();
  push(); translate(0, -WH + 22, 0); box(170, 45, WT); pop();   // verga
  drawMerlons(2 * H, true);
  pop();

  // portão de madeira (recuado no vão)
  bindPhong(MAT.wood);
  push(); translate(0, -52, H - 2); box(128, 104, 10); pop();

  // ----- torres nos 4 cantos: cilindro + telhado (cone da NOSSA revolução)
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const tx = sx * H, tz = sz * H;
      bindPhong(MAT.stone);
      push(); translate(tx, -CASTLE.towerH / 2, tz);
      cylinder(CASTLE.towerR, CASTLE.towerH, 20, 1); pop();
      bindPhong(MAT.roof);
      push(); translate(tx, -CASTLE.towerH, tz);
      scale(CASTLE.towerR + 16, 95, CASTLE.towerR + 16);
      model(CONE_UNIT); pop();
    }
  }

  // ----- bandeiras (hierarquia: torre -> mastro -> pano que balança)
  for (const s of [-1, 1]) {
    const tx = s * H, tz = s * H;
    push();
    translate(tx, -CASTLE.towerH - 95, tz);     // ápice do telhado
    bindPhong(MAT.wood);
    push(); translate(0, -30, 0); cylinder(2.2, 60, 8, 1); pop();
    bindPhong(MAT.band);
    push();
    translate(0, -52, 0);
    rotateY(0.3 * Math.sin(tSec * 2.2 + s));    // tremula
    translate(0, 0, 14);
    box(1.4, 14, 26);
    pop();
    pop();
  }

  // ----- monte de neve do pátio (pedestal do boneco)
  bindPhong(MAT.snow);
  push(); translate(0, 8, 0); scale(1, 0.22, 1); sphere(170, 24, 12); pop();

  // ----- lampião do portão (a luz pontual "vive" aqui quando não há fogo)
  bindPhong(MAT.metal);
  push(); translate(LANTERN_POS[0], -48, LANTERN_POS[2]); cylinder(3, 96, 8, 1); pop();
  bindPhong(MAT.fire, { emissive: [1.0, 0.78, 0.38] });
  push(); translate(LANTERN_POS[0], LANTERN_POS[1], LANTERN_POS[2]); sphere(9, 12, 8); pop();
}

/* ---------------- boneco de neve ---------------- */

/* Acessórios posicionados ADAPTATIVAMENTE: alturas como frações da
 * altura total e raios amostrados do próprio perfil — o rosto continua
 * no lugar certo mesmo se o jogador redesenhar a silhueta. */
function drawSnowmanFace(st) {
  const topY = st.minY, Ht = st.height;
  const sc = Ht / 470;

  // olhos de carvão
  const eyeY = topY + 0.16 * Ht;
  const rEye = profileRadiusAtY(st.samples, eyeY) || st.maxR * 0.4;
  bindPhong(MAT.coal);
  for (const sgn of [-1, 1]) {
    push();
    translate(rEye * 0.94 * Math.sin(sgn * 0.36), eyeY, rEye * 0.94 * Math.cos(0.36));
    sphere(7.5 * sc, 10, 8);
    pop();
  }

  // nariz de cenoura — cone vindo da nossa superfície de revolução
  const noseY = topY + 0.225 * Ht;
  const rNose = profileRadiusAtY(st.samples, noseY) || st.maxR * 0.4;
  bindPhong(MAT.carrot);
  push();
  translate(0, noseY, rNose * 0.96);
  rotateX(-HALF_PI);                  // ápice (-Y local) aponta para +Z
  scale(8.5 * sc, 58 * sc, 8.5 * sc);
  model(CONE_UNIT);
  pop();

  // boca sorridente (cantos para cima)
  const mouthY = topY + 0.30 * Ht;
  const rM = profileRadiusAtY(st.samples, mouthY) || st.maxR * 0.4;
  bindPhong(MAT.coal);
  for (let i = -2; i <= 2; i++) {
    const a = i * 0.17;
    const dipY = (2 - Math.abs(i)) * 3.2 * sc;
    push();
    translate(rM * 0.97 * Math.sin(a), mouthY + dipY, rM * 0.97 * Math.cos(a));
    sphere(3.6 * sc, 8, 6);
    pop();
  }

  // botões
  for (const f of [0.48, 0.58, 0.68]) {
    const by = topY + f * Ht;
    const rb = profileRadiusAtY(st.samples, by) || st.maxR * 0.6;
    push(); translate(0, by, rb * 0.985); sphere(5.5 * sc, 8, 6); pop();
  }

  // braços de graveto com galho-filho (transformação aninhada)
  const armY = topY + 0.42 * Ht;
  const rA = profileRadiusAtY(st.samples, armY) || st.maxR * 0.8;
  bindPhong(MAT.wood);
  for (const sgn of [-1, 1]) {
    push();
    translate(sgn * rA * 0.92, armY, 0);
    rotateZ(sgn * (HALF_PI - 0.45));  // braço apontando para fora/cima
    translate(0, -55 * sc, 0);
    cylinder(4 * sc, 110 * sc, 8, 1);
    translate(0, -52 * sc, 0);        // filho herda a transformação do pai
    rotateZ(sgn * 0.7);
    translate(0, -16 * sc, 0);
    cylinder(2.6 * sc, 34 * sc, 6, 1);
    pop();
  }

  // cartola (aba + copa + fita)
  const rHead = profileRadiusAtY(st.samples, topY + 0.07 * Ht) || st.maxR * 0.4;
  const brimY = topY + 0.035 * Ht;
  bindPhong(MAT.felt);
  push(); translate(0, brimY, 0); cylinder(rHead * 1.5, 7 * sc, 20, 1); pop();
  push(); translate(0, brimY - 40 * sc, 0); cylinder(rHead * 0.92, 80 * sc, 20, 1); pop();
  bindPhong(MAT.band);
  push(); translate(0, brimY - 10 * sc, 0); cylinder(rHead * 0.95, 14 * sc, 20, 1); pop();
}

function drawSnowman(melt) {
  push();
  translate(0, -26, 0);   // em cima do monte do pátio

  if (melt < 1) {
    // derretendo: encolhe na vertical e alarga (escala em torno da base)
    push();
    scale(1 + 0.22 * melt, Math.max(0.05, 1 - 0.32 * melt), 1 + 0.22 * melt);
    bindPhong(MAT.snow, { melt });
    model(snowGeom);
    drawSnowmanFace(SNOW_STATS);
    pop();
  } else {
    // derreteu de vez: restam a cartola e a cenoura...
    bindPhong(MAT.felt);
    push(); translate(40, -8, 20); rotateZ(0.5); cylinder(46, 8, 16, 1); pop();
    bindPhong(MAT.carrot);
    push(); translate(-50, -8, 40); rotateZ(HALF_PI); scale(8, 55, 8); model(CONE_UNIT); pop();
  }

  // poça de degelo
  if (melt > 0.03) {
    resetShader();
    push();
    translate(0, -3, 0);
    rotateX(HALF_PI);
    fill(185, 212, 235, 150 * melt);
    circle(0, 0, 2 * (SNOW_STATS.maxR * (0.6 + 1.6 * melt)));
    pop();
  }
  pop();
}

/* ---------------- nevasca ---------------- */
let FLAKES = [];

function initSnowfall(n) {
  FLAKES = [];
  for (let i = 0; i < n; i++) {
    FLAKES.push({
      x: random(-1100, 1100), y: random(-1100, 0), z: random(-1100, 1100),
      spd: random(45, 95), ph: random(TWO_PI), amp: random(8, 26),
    });
  }
}

function updateSnowfall(dt) {
  for (const f of FLAKES) {
    f.y += f.spd * dt;            // +y é para baixo: o floco cai
    if (f.y > 0) {
      f.y = -1100;
      f.x = random(-1100, 1100);
      f.z = random(-1100, 1100);
    }
  }
}

function drawSnowfall(tSec) {
  resetShader();
  fill(255);
  for (const f of FLAKES) {
    push();
    translate(
      f.x + Math.sin(tSec * 1.3 + f.ph) * f.amp,
      f.y,
      f.z + Math.cos(tSec * 1.1 + f.ph) * f.amp * 0.6
    );
    sphere(2.4, 6, 4);
    pop();
  }
}
