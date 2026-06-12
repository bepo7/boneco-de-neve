/* =====================================================================
 * game.js — Fase de DEFESA: ondas, canhões, projéteis e colisões
 *
 * Canhões inimigos cercam o castelo e lançam bolas de fogo em arco
 * BALÍSTICO (velocidade inicial resolvida em forma fechada — ver
 * mathutils.solveBallistic) por cima dos muros, mirando o boneco.
 * O jogador atira bolas de neve a partir da câmera.
 *
 * [CONCEITO: Volumes Envolventes]
 *  - bola de neve × bola de fogo .... esfera × esfera
 *  - bola de neve × canhão ......... esfera × AABB
 *  - bola de fogo × boneco ......... esfera × esfera (envolvente do perfil)
 * (tecla B desenha os volumes)
 * ===================================================================== */

'use strict';

const GAME_CFG = {
  snowmanMaxHP: 100,
  fireballDamage: 12,
  fireballRadius: 13,
  snowballRadius: 10,
  snowballSpeed: 1050,
  snowGravity: [0, 260, 0],   // +y é para baixo
  fireGravity: [0, 350, 0],
  cannonRing: 640,
  cannonHalf: [48, 42, 48],   // meia-dimensão do AABB do canhão
  shotCooldown: 0.28,
  waveRest: 3.0,
  finalWave: 5,
};

const GAME = {
  state: 'BUILD',             // BUILD | PLAY | OVER
  paused: false,
  debugBounds: false,
  lowQuality: false,
  hp: GAME_CFG.snowmanMaxHP,
  score: 0,
  wave: 0,
  cannons: [],
  fireballs: [],
  snowballs: [],
  particles: [],
  waveTimer: 0,
  shotTimer: 0,
  hitFlash: 0,
  msg: null,                  // {title, sub, until}
};

function gameMessage(title, sub, dur) {
  GAME.msg = { title, sub, until: millis() / 1000 + dur };
}

function meltAmount() {
  if (GAME.state === 'OVER') return 1;
  return 1 - GAME.hp / GAME_CFG.snowmanMaxHP;
}

function startGame() {
  GAME.state = 'PLAY';
  GAME.paused = false;
  GAME.hp = GAME_CFG.snowmanMaxHP;
  GAME.score = 0;
  GAME.wave = 0;
  GAME.cannons = [];
  GAME.fireballs = [];
  GAME.snowballs = [];
  GAME.particles = [];
  GAME.waveTimer = 1.5;
  gameMessage('DEFENDA O BONECO!', 'derrube os canhões antes que ele derreta', 3.2);
}

function backToEditor() {
  GAME.state = 'BUILD';
  GAME.paused = false;
  GAME.hp = GAME_CFG.snowmanMaxHP;   // boneco "novo" no editor
  GAME.msg = null;
  GAME.cannons = [];
  GAME.fireballs = [];
  GAME.snowballs = [];
  GAME.particles = [];
}

/* ---------------- ondas e canhões ---------------- */

function spawnWave(n) {
  const count = Math.min(2 + n, 8);
  const base = random(TWO_PI);
  for (let i = 0; i < count; i++) {
    const a = base + (i / count) * TWO_PI + random(-0.22, 0.22);
    GAME.cannons.push({
      pos: [Math.cos(a) * GAME_CFG.cannonRing, 0, Math.sin(a) * GAME_CFG.cannonRing],
      hp: 2,
      rise: 0,                              // animação de surgimento
      cooldown: random(2.0, 4.5),
      charge: 0,                            // brilho de "carregando"
      flash: 0,
      yaw: a + PI,                          // começa olhando para o centro
      pitch: 0.5,
      plannedShot: null,
    });
  }
}

/* Mira balística: alvo = centro de massa do boneco (com ruído), tempo de
 * voo sorteado; v0 sai em forma fechada e o cano gira para acompanhar. */
function planCannonShot(c) {
  const muzzle = cannonMuzzle(c);
  const target = [
    random(-55, 55),
    SNOW_STATS.boundCenter[1] - 26 + random(-40, 40),
    random(-55, 55),
  ];
  const T = random(1.9, 2.5);
  const v0 = solveBallistic(muzzle, target, T, GAME_CFG.fireGravity);
  c.plannedShot = { v0 };
  c.yaw = Math.atan2(v0[0], v0[2]);
  c.pitch = Math.atan2(-v0[1], Math.hypot(v0[0], v0[2]));
}

/* Cinemática direta do cano (mesma cadeia de transformações do desenho):
 * dir = RotY(yaw)·RotX(pitch)·ẑ , pivô em (x, -58, z), comprimento 78. */
function cannonMuzzle(c) {
  const cp = Math.cos(c.pitch), sp = Math.sin(c.pitch);
  const sy = Math.sin(c.yaw), cy = Math.cos(c.yaw);
  const dir = [cp * sy, -sp, cp * cy];
  return v3add([c.pos[0], -58, c.pos[2]], v3scale(dir, 78));
}

function fireCannon(c) {
  if (!c.plannedShot) planCannonShot(c);
  GAME.fireballs.push({
    pos: cannonMuzzle(c),
    vel: c.plannedShot.v0,
    r: GAME_CFG.fireballRadius,
  });
  c.plannedShot = null;
  c.flash = 0.6;
}

/* ---------------- tiro do jogador ---------------- */

function firePlayerSnowball(origin, dir) {
  if (GAME.shotTimer > 0) return;
  GAME.shotTimer = GAME_CFG.shotCooldown;
  GAME.snowballs.push({
    pos: v3add(origin, v3scale(dir, 60)),
    vel: v3scale(dir, GAME_CFG.snowballSpeed),
    r: GAME_CFG.snowballRadius,
    life: 5,
  });
}

/* ---------------- partículas ---------------- */

function spawnParticles(pos, kind) {
  const n = kind === 'scorch' ? 7 : 9;
  for (let i = 0; i < n; i++) {
    GAME.particles.push({
      pos: pos.slice(),
      vel: [random(-90, 90), random(-150, -20), random(-90, 90)],
      t: 0,
      life: random(0.45, 0.9),
      size: random(5, 13),
      kind,
    });
  }
}

/* ---------------- atualização por frame ---------------- */

function updateGame(dt) {
  GAME.shotTimer = Math.max(0, GAME.shotTimer - dt);
  GAME.hitFlash = Math.max(0, GAME.hitFlash - 2.5 * dt);
  if (GAME.msg && millis() / 1000 > GAME.msg.until) GAME.msg = null;

  if (GAME.state !== 'PLAY' || GAME.paused) {
    updateParticlesOnly(dt);
    return;
  }

  // próxima onda quando o campo está limpo
  if (GAME.cannons.length === 0) {
    GAME.waveTimer -= dt;
    if (GAME.waveTimer <= 0) {
      GAME.wave++;
      spawnWave(GAME.wave);
      gameMessage('ONDA ' + GAME.wave,
        GAME.wave === GAME_CFG.finalWave ? 'última onda — aguente firme!' : null, 2.2);
    }
  }

  // ----- canhões: surgem, miram, carregam e atiram
  for (const c of GAME.cannons) {
    c.rise = Math.min(1, c.rise + dt / 0.8);
    c.flash = Math.max(0, c.flash - 2.2 * dt);
    if (c.rise >= 1) {
      c.cooldown -= dt;
      if (c.cooldown <= 0.7 && !c.plannedShot) planCannonShot(c);
      c.charge = c.cooldown <= 0.7 ? 1 - c.cooldown / 0.7 : 0;
      if (c.cooldown <= 0) {
        fireCannon(c);
        c.cooldown = Math.max(4.6 - 0.35 * GAME.wave, 2.4) + random(-0.4, 0.8);
        c.charge = 0;
      }
    }
  }

  // ----- bolas de fogo (integração semi-implícita de Euler)
  for (let i = GAME.fireballs.length - 1; i >= 0; i--) {
    const f = GAME.fireballs[i];
    f.vel = v3add(f.vel, v3scale(GAME_CFG.fireGravity, dt));
    f.pos = v3add(f.pos, v3scale(f.vel, dt));

    // boneco (esfera envolvente do perfil, deslocada para cima do monte)
    const bc = [0, SNOW_STATS.boundCenter[1] - 26, 0];
    if (sphereSphere(f.pos, f.r, bc, SNOW_STATS.boundRadius)) {
      GAME.fireballs.splice(i, 1);
      GAME.hp = Math.max(0, GAME.hp - GAME_CFG.fireballDamage);
      GAME.hitFlash = 1;
      spawnParticles(f.pos, 'splash');
      if (GAME.hp <= 0) {
        GAME.state = 'OVER';
        GAME.msg = null;
        GAME.fireballs = [];      // nada fica congelado no ar
        GAME.snowballs = [];
        break;
      }
      continue;
    }
    // chão
    if (f.pos[1] > -6) {
      GAME.fireballs.splice(i, 1);
      spawnParticles([f.pos[0], -8, f.pos[2]], 'scorch');
    }
  }

  // ----- bolas de neve do jogador
  for (let i = GAME.snowballs.length - 1; i >= 0; i--) {
    const s = GAME.snowballs[i];
    s.life -= dt;
    s.vel = v3add(s.vel, v3scale(GAME_CFG.snowGravity, dt));
    s.pos = v3add(s.pos, v3scale(s.vel, dt));
    let dead = s.life <= 0 || s.pos[1] > -2;
    if (s.pos[1] > -2) spawnParticles([s.pos[0], -6, s.pos[2]], 'puff');

    // intercepta bolas de fogo no ar (esfera × esfera, com folga)
    if (!dead) {
      for (let j = GAME.fireballs.length - 1; j >= 0; j--) {
        const f = GAME.fireballs[j];
        if (sphereSphere(s.pos, s.r + 5, f.pos, f.r)) {
          GAME.fireballs.splice(j, 1);
          GAME.score += 15;
          spawnParticles(f.pos, 'puff');
          dead = true;
          break;
        }
      }
    }
    // acerta canhões (esfera × AABB)
    if (!dead) {
      for (let j = GAME.cannons.length - 1; j >= 0; j--) {
        const c = GAME.cannons[j];
        const bb = aabbAt([c.pos[0], -42, c.pos[2]], GAME_CFG.cannonHalf);
        if (sphereAABB(s.pos, s.r, bb.min, bb.max)) {
          c.hp--;
          c.flash = 1;
          spawnParticles(s.pos, 'puff');
          dead = true;
          if (c.hp <= 0) {
            GAME.cannons.splice(j, 1);
            GAME.score += 100;
            spawnParticles([c.pos[0], -50, c.pos[2]], 'puff');
            spawnParticles([c.pos[0], -50, c.pos[2]], 'scorch');
            if (GAME.cannons.length === 0) {
              GAME.score += 50 * GAME.wave;
              GAME.waveTimer = GAME_CFG.waveRest;
              gameMessage(
                GAME.wave === GAME_CFG.finalWave ? 'O REINO ESTÁ SALVO! ❄' : 'ONDA LIMPA!',
                '+' + 50 * GAME.wave + ' de bônus' +
                (GAME.wave >= GAME_CFG.finalWave ? ' — modo infinito ativado' : ''),
                2.6);
            }
          }
          break;
        }
      }
    }
    if (dead) GAME.snowballs.splice(i, 1);
  }

  updateParticlesOnly(dt);
}

function updateParticlesOnly(dt) {
  for (let i = GAME.particles.length - 1; i >= 0; i--) {
    const p = GAME.particles[i];
    p.t += dt;
    p.vel = v3scale(p.vel, 1 - 2.2 * dt);
    p.pos = v3add(p.pos, v3scale(p.vel, dt));
    if (p.t > p.life) GAME.particles.splice(i, 1);
  }
}

/* ---------------- desenho das entidades ---------------- */

function drawCannons(tSec) {
  for (const c of GAME.cannons) {
    const rise = 1 - Math.pow(1 - c.rise, 3);   // easeOutCubic
    const ch = c.charge, fl = c.flash;
    const emissive = [0.85 * ch + 0.9 * fl, 0.28 * ch + 0.9 * fl, 0.05 * ch + 0.9 * fl];

    push();
    translate(c.pos[0], (1 - rise) * 90, c.pos[2]);
    rotateY(c.yaw);

    // corpo
    bindPhong(MAT.metal, { emissive });
    push(); translate(0, -28, 0); box(64, 56, 92); pop();

    // rodas (tori com eixo X)
    bindPhong(MAT.wood);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        push();
        translate(sx * 38, -18, sz * 28);
        rotateZ(HALF_PI);
        torus(16, 5, 14, 8);
        pop();
      }
    }

    // cano (pivô no topo do corpo) — hierarquia: base -> yaw -> pitch
    bindPhong(MAT.metal, { emissive });
    push();
    translate(0, -58, 0);
    rotateX(c.pitch);
    push(); translate(0, 0, 40); rotateX(HALF_PI); cylinder(15, 80, 14, 1); pop();
    push(); translate(0, 0, 80); rotateX(HALF_PI); torus(16, 4, 12, 8); pop();
    pop();

    pop();
  }
}

function drawProjectiles(tSec) {
  // bolas de fogo: pulso emissivo
  for (const f of GAME.fireballs) {
    const pulse = 0.85 + 0.25 * Math.sin(tSec * 21 + f.pos[0]);
    bindPhong(MAT.fire, { emissive: [0.95 * pulse, 0.4 * pulse, 0.06] });
    push(); translate(f.pos[0], f.pos[1], f.pos[2]); sphere(f.r, 12, 10); pop();
  }
  // bolas de neve
  bindPhong(MAT.snowball);
  for (const s of GAME.snowballs) {
    push(); translate(s.pos[0], s.pos[1], s.pos[2]); sphere(s.r, 12, 10); pop();
  }
}

function drawParticles() {
  resetShader();
  for (const p of GAME.particles) {
    const k = p.t / p.life;
    const a = 200 * (1 - k);
    if (p.kind === 'puff') fill(250, 252, 255, a);
    else if (p.kind === 'splash') fill(255, 150, 60, a);
    else fill(90, 80, 75, a);
    push();
    translate(p.pos[0], p.pos[1], p.pos[2]);
    sphere(p.size * (1 + 1.6 * k), 7, 5);
    pop();
  }
}

/* Visualização dos volumes envolventes (tecla B) */
function drawDebugBounds() {
  resetShader();
  // AABB dos canhões
  fill(255, 70, 70, 60);
  for (const c of GAME.cannons) {
    push();
    translate(c.pos[0], -42, c.pos[2]);
    box(GAME_CFG.cannonHalf[0] * 2, GAME_CFG.cannonHalf[1] * 2, GAME_CFG.cannonHalf[2] * 2);
    pop();
  }
  // esferas dos projéteis
  fill(90, 255, 120, 70);
  for (const f of GAME.fireballs) {
    push(); translate(f.pos[0], f.pos[1], f.pos[2]); sphere(f.r + 2, 10, 8); pop();
  }
  fill(110, 170, 255, 70);
  for (const s of GAME.snowballs) {
    push(); translate(s.pos[0], s.pos[1], s.pos[2]); sphere(s.r + 2, 10, 8); pop();
  }
  // esfera envolvente do boneco
  fill(120, 240, 255, 38);
  push();
  translate(0, SNOW_STATS.boundCenter[1] - 26, 0);
  sphere(SNOW_STATS.boundRadius, 14, 10);
  pop();
}
