/* =====================================================================
 * sketch.js — SnowMaker & Defender (integração)
 *
 * Pipeline de cada frame:
 *   1. CÉU — quad de tela cheia com o shader de RAY MARCHING (SDFs),
 *      desenhado sem teste/escrita de profundidade.
 *   2. CENA 3D — câmera em perspectiva + rotação ARCBALL aplicada ao
 *      mundo; tudo renderizado com o NOSSO shader de Phong.
 *   3. HUD — camada 2D (p5.Graphics) projetada por cima em ortográfica.
 *
 * Convenção de espaço: chão em y=0, "para cima" é -Y (ver mathutils.js).
 * ===================================================================== */

'use strict';

/* ---------------- globais ---------------- */
let phongShader, skyShader;
let TEX;                      // texturas procedurais {snow, stone, flat}
let hud;                      // camada 2D
let arcCam;                   // câmera arcball (não usar "arc": é função do p5)
let profile, editor;          // perfil de Bézier + editor
let snowGeom = null;          // malha do boneco (superfície de revolução)
let SNOW_STATS = null;        // medidas do perfil (altura, raios, envolvente)
let CONE_UNIT = null;         // cone unitário (nossa revolução)

const FRAME = {               // estado de luz do frame (espaço de visão)
  sunDirView: [0, 0, 1],
  sunColor: [1, 0.96, 0.88],
  ambient: [0.34, 0.38, 0.46],
  pointPosView: [0, 0, 0],
  pointColor: [0, 0, 0],
  attenuation: [1, 0, 0],
  fogColor: [0.93, 0.95, 0.98],
};

const CAM = {
  center: [0, -170, 0],
  eyeBase: [0, -330, 980],
  up: [0, 1, 0],
  fovy: Math.PI / 3,
};

/* Direção PARA o sol no espaço do modelo — usada igualzinha pelo céu
 * (ray marching) e pelo Phong: a iluminação dos dois mundos coincide. */
const SUN_DIR_MODEL = v3norm([0.55, -0.60, -0.58]);

/* ---------------- setup ---------------- */
function setup() {
  createCanvas(windowWidth, windowHeight, WEBGL);
  pixelDensity(1);
  noStroke();
  textureMode(NORMAL);
  textureWrap(MIRROR);        // esconde emendas do ruído ao repetir UV
  noiseSeed(7);
  noiseDetail(4, 0.5);

  TEX = createAllTextures();
  phongShader = createShader(PHONG_VERT, PHONG_FRAG);
  skyShader = createShader(SKY_VERT, SKY_FRAG);

  CONE_UNIT = buildUnitCone(24);

  profile = new BezierProfile();
  rebuildSnowman();
  editor = new ProfileEditor(profile);

  arcCam = new Arcball();
  initSnowfall(140);

  hud = createGraphics(windowWidth, windowHeight);
  hud.pixelDensity(1);

  document.oncontextmenu = () => false;
}

/* Regenera a malha do boneco a partir do perfil de Bézier atual.
 * [Curva paramétrica 2D] → [amostras + normais] → [malha de revolução] */
function rebuildSnowman() {
  const samples = profile.samplePoints(26);
  if (snowGeom && typeof freeGeometry === 'function') freeGeometry(snowGeom);
  snowGeom = buildRevolutionGeometry(samples, 56);
  SNOW_STATS = computeProfileStats(samples);
}

/* ---------------- câmera ---------------- */
function currentEye() {
  return v3add(CAM.center, v3scale(v3sub(CAM.eyeBase, CAM.center), arcCam.zoom));
}

/* Câmera expressa no espaço do MODELO (desfazendo a rotação do arcball):
 * usada para os raios do céu E para a direção dos tiros do jogador. */
function cameraInModel() {
  const eye = currentEye();
  const b = screenBasis(eye, CAM.center, CAM.up);
  return {
    eye: arcCam.invRotate(eye),
    right: arcCam.invRotate(b.right),
    upS: arcCam.invRotate(b.upS),
    fw: arcCam.invRotate(b.fw),
  };
}

/* Raio que parte da câmera e passa pelo pixel (mx,my) — mesma matemática
 * da projeção em perspectiva, invertida. */
function mouseRay(mx, my) {
  const cm = cameraInModel();
  const tanHF = Math.tan(CAM.fovy / 2);
  const aspect = width / height;
  const ndcX = (mx - width / 2) / (width / 2);
  const ndcY = (height / 2 - my) / (height / 2);
  const dir = v3norm(v3add(
    cm.fw,
    v3add(v3scale(cm.right, tanHF * aspect * ndcX),
          v3scale(cm.upS, tanHF * ndcY))
  ));
  return { origin: cm.eye, dir };
}

/* Luzes do frame transformadas para o espaço de visão (CPU → uniforms) */
function updateFrameLighting() {
  const eye = currentEye();
  const rows = camRows(eye, CAM.center, CAM.up);

  FRAME.sunDirView = viewVec(rows, arcCam.rotate(SUN_DIR_MODEL));

  // luz pontual: a bola de fogo mais próxima do boneco; senão, o lampião
  let pp = LANTERN_POS;
  let pc = [0.55, 0.34, 0.16];
  let att = [1.0, 0.0025, 0.000004];
  let best = Infinity;
  for (const f of GAME.fireballs) {
    const d = v3len(f.pos);
    if (d < best) { best = d; pp = f.pos; }
  }
  if (best < Infinity) {
    pc = [1.5, 0.62, 0.18];
    att = [1.0, 0.0018, 0.0000022];
  }
  FRAME.pointPosView = viewPoint(rows, eye, arcCam.rotate(pp));
  FRAME.pointColor = pc;
  FRAME.attenuation = att;
}

/* ---------------- laço principal ---------------- */
function draw() {
  const dt = Math.min(deltaTime, 50) / 1000;
  const tSec = millis() / 1000;

  // atualização
  updateSnowfall(dt);
  if (GAME.state === 'BUILD' && !arcCam.dragging) arcCam.autoSpin(dt);
  updateGame(dt);
  updateFrameLighting();

  const gl = drawingContext;
  background(0);

  // ----- passo 1: céu por ray marching -----
  const cm = cameraInModel();
  shader(skyShader);
  skyShader.setUniform('uTime', tSec);
  skyShader.setUniform('uAspect', width / height);
  skyShader.setUniform('uTanHalfFov', Math.tan(CAM.fovy / 2));
  skyShader.setUniform('uSteps', GAME.lowQuality ? 26 : 52);
  skyShader.setUniform('uCamPos', cm.eye);
  skyShader.setUniform('uCamRight', cm.right);
  skyShader.setUniform('uCamUp', cm.upS);
  skyShader.setUniform('uCamForward', cm.fw);
  skyShader.setUniform('uSunDir', SUN_DIR_MODEL);
  gl.disable(gl.DEPTH_TEST);
  gl.depthMask(false);
  plane(2, 2);                 // o vertex shader ignora as matrizes
  gl.depthMask(true);
  gl.enable(gl.DEPTH_TEST);

  // ----- passo 2: cena 3D -----
  const eye = currentEye();
  perspective(CAM.fovy, width / height, 10, 8000);
  camera(eye[0], eye[1], eye[2],
         CAM.center[0], CAM.center[1], CAM.center[2],
         CAM.up[0], CAM.up[1], CAM.up[2]);
  arcCam.applyToScene();          // rotação acumulada (Rodrigues) no mundo

  drawCastle(tSec);
  drawSnowman(meltAmount());
  drawCannons(tSec);
  drawProjectiles(tSec);
  drawParticles();
  if (GAME.debugBounds) drawDebugBounds();
  drawSnowfall(tSec);

  // ----- passo 3: HUD 2D por cima -----
  drawHUD(hud);
  resetShader();
  camera();
  ortho(-width / 2, width / 2, -height / 2, height / 2);
  gl.disable(gl.DEPTH_TEST);
  image(hud, -width / 2, -height / 2, width, height);
  gl.enable(gl.DEPTH_TEST);
}

/* ---------------- interação ---------------- */
let pressX = 0, pressY = 0, wasDrag = false, editorOwnsMouse = false;

function mousePressed() {
  pressX = mouseX;
  pressY = mouseY;
  wasDrag = false;
  editorOwnsMouse = false;
  if (GAME.state === 'BUILD' && editor.press(mouseX, mouseY)) {
    editorOwnsMouse = true;
    return false;
  }
  arcCam.startDrag(mouseX, mouseY, width, height);
  return false;
}

function mouseDragged() {
  if (Math.hypot(mouseX - pressX, mouseY - pressY) > 6) wasDrag = true;
  if (editorOwnsMouse) {
    editor.drag(mouseX, mouseY);
  } else if (arcCam.dragging) {
    const b = screenBasis(currentEye(), CAM.center, CAM.up);
    arcCam.drag(mouseX, mouseY, width, height, b);
  }
  return false;
}

function mouseReleased() {
  if (editorOwnsMouse) {
    editor.release();
    editorOwnsMouse = false;
    return false;
  }
  arcCam.endDrag();
  // clique "seco" (sem arrastar) = tiro
  if (!wasDrag && GAME.state === 'PLAY' && !GAME.paused) {
    const ray = mouseRay(mouseX, mouseY);
    firePlayerSnowball(ray.origin, ray.dir);
  }
  return false;
}

function mouseWheel(e) {
  arcCam.changeZoom(e.delta > 0 ? 1 : -1);
  return false;                // não rola a página
}

function keyPressed() {
  if (keyCode === ENTER) {
    if (GAME.state === 'BUILD') {
      rebuildSnowman();
      startGame();
    } else if (GAME.state === 'OVER') {
      backToEditor();
    }
    return false;
  }
  const k = typeof key === 'string' ? key.toLowerCase() : key;

  if (GAME.state === 'BUILD') {
    if (k === '1') { profile.reset('classico'); rebuildSnowman(); }
    if (k === '2') { profile.reset('esguio'); rebuildSnowman(); }
    if (k === '3') { profile.reset('rechonchudo'); rebuildSnowman(); }
  } else {
    if (k === 'e') backToEditor();
    if (k === 'r' && GAME.state !== 'BUILD') startGame();
    if (k === 'p' && GAME.state === 'PLAY') GAME.paused = !GAME.paused;
    if (k === ' ' && GAME.state === 'PLAY' && !GAME.paused) {
      const ray = mouseRay(mouseX, mouseY);
      firePlayerSnowball(ray.origin, ray.dir);
      return false;
    }
  }
  if (k === 'b') GAME.debugBounds = !GAME.debugBounds;
  if (k === 'q') GAME.lowQuality = !GAME.lowQuality;
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  hud.resizeCanvas(windowWidth, windowHeight);
  editor.layout();
}
