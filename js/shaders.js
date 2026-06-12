/* =====================================================================
 * shaders.js — [CONCEITO: Pipeline Programável / GLSL]
 *
 * Os shaders ficam embutidos como strings para o projeto rodar até
 * abrindo o index.html direto do disco (sem servidor, sem CORS).
 *
 *  1) PHONG_VERT / PHONG_FRAG — substituem o pipeline fixo do p5:
 *     Modelo de Iluminação de Phong (ambiente + difusa + especular),
 *     luz direcional (sol) + luz pontual COM ATENUAÇÃO, bump mapping
 *     em espaço tangente (TBN) e névoa por distância.
 *  2) SKY_VERT / SKY_FRAG — quad de tela cheia com RAY MARCHING:
 *     nuvens por SDFs unidas com smooth-min, sol e arco-íris físico
 *     (cone de ~42° em torno do ponto antissolar).
 * ===================================================================== */

'use strict';

/* Ruído de valor 2D em GLSL (hash + interpolação suave) — compartilhado */
const GLSL_NOISE = `
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 345.45));
  p += dot(p, p + 34.345);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
`;

/* =====================================================================
 * VERTEX SHADER (Phong)
 * Leva posição/normal para o ESPAÇO DE VISÃO e calcula a TANGENTE
 * analítica: toda a nossa geometria relevante é superfície de revolução
 * em torno do eixo Y local, então a direção tangente (direção θ) é
 * simplesmente (-z, 0, x) — exata para o boneco, cilindros, esferas
 * e cones, e uma boa aproximação para as caixas (bump fraco nelas).
 * ===================================================================== */
const PHONG_VERT = `
precision highp float;

attribute vec3 aPosition;
attribute vec3 aNormal;
attribute vec2 aTexCoord;

uniform mat4 uModelViewMatrix;
uniform mat4 uProjectionMatrix;
uniform mat3 uNormalMatrix;

varying vec3 vViewPos;
varying vec3 vNormal;
varying vec3 vTangent;
varying vec2 vUV;

void main() {
  vec4 vp = uModelViewMatrix * vec4(aPosition, 1.0);
  vViewPos = vp.xyz;
  vNormal = uNormalMatrix * aNormal;

  vec3 t = vec3(-aPosition.z, 0.0, aPosition.x);
  if (dot(t, t) < 1e-6) t = vec3(1.0, 0.0, 0.0);
  vTangent = uNormalMatrix * normalize(t);

  vUV = aTexCoord;
  gl_Position = uProjectionMatrix * vp;
}
`;

/* =====================================================================
 * FRAGMENT SHADER (Phong + Bump Mapping + atenuação + névoa)
 *
 * Modelo de Phong por luz:
 *   I = Ia·ka + Il·[ kd·max(N·L,0) + ks·max(R·V,0)^shininess ]
 * Luz pontual atenuada por 1/(kc + kl·d + kq·d²).
 *
 * Bump mapping: a altura h vem de uma textura procedural; o gradiente
 * (dh/du, dh/dv) perturba a normal na base TBN:
 *   N' = normalize(N − k·(dh/du·T + dh/dv·B))
 * ===================================================================== */
const PHONG_FRAG = `
precision highp float;

varying vec3 vViewPos;
varying vec3 vNormal;
varying vec3 vTangent;
varying vec2 vUV;

uniform sampler2D uColorMap;
uniform sampler2D uBumpMap;
uniform float uUseColorMap;   // 0..1: mistura cor base x textura
uniform vec3  uBaseColor;
uniform float uUVScale;
uniform float uBumpStrength;
uniform float uShininess;
uniform float uSpecStrength;
uniform float uGlint;         // 1.0 = brilho granular de neve
uniform vec3  uEmissive;
uniform float uAlpha;
uniform float uMelt;          // 0..1 derretimento (escurece e "molha")

uniform vec3 uSunDirView;     // direcao PARA o sol, em espaco de visao
uniform vec3 uSunColor;
uniform vec3 uAmbientColor;
uniform vec3 uPointPosView;   // luz pontual em espaco de visao
uniform vec3 uPointColor;
uniform vec3 uAttenuation;    // (kc, kl, kq)

uniform vec3  uFogColor;
uniform float uFogNear;
uniform float uFogFar;

${GLSL_NOISE}

vec3 phongLight(vec3 N, vec3 V, vec3 L, vec3 lightCol, vec3 albedo, float specMul) {
  float diff = max(dot(N, L), 0.0);
  vec3 R = reflect(-L, N);
  float spec = pow(max(dot(R, V), 0.0), uShininess);
  return lightCol * (diff * albedo + specMul * spec);
}

void main() {
  // Base TBN (re-ortogonalizada apos a interpolacao dos varyings)
  vec3 N = normalize(vNormal);
  vec3 T = vTangent - N * dot(N, vTangent);
  if (dot(T, T) < 1e-8) T = vec3(1.0, 0.0, 0.0);
  T = normalize(T);
  vec3 B = cross(N, T);

  vec2 uv = vUV * uUVScale;

  // ---------- Bump mapping ----------
  float eps = 1.0 / 96.0;
  float h0 = texture2D(uBumpMap, uv).r;
  float hU = texture2D(uBumpMap, uv + vec2(eps, 0.0)).r;
  float hV = texture2D(uBumpMap, uv + vec2(0.0, eps)).r;
  float dhdu = (hU - h0) / eps;
  float dhdv = (hV - h0) / eps;
  N = normalize(N - uBumpStrength * 0.035 * (dhdu * T + dhdv * B));

  // ---------- Albedo ----------
  vec3 albedo = mix(uBaseColor, texture2D(uColorMap, uv).rgb, uUseColorMap);
  albedo *= mix(1.0, 0.78, uMelt); // neve derretendo fica encharcada

  vec3 V = normalize(-vViewPos);

  // brilho granular da neve (cintilacao especular por ruido)
  float g = 1.0;
  if (uGlint > 0.5) {
    float n = vnoise(uv * 42.0 + N.xy * 5.0);
    g = 0.55 + 2.6 * pow(n, 8.0);
  }
  float specMul = uSpecStrength * g * (1.0 + 1.5 * uMelt);

  // ---------- Phong: ambiente + sol + luz pontual atenuada ----------
  vec3 col = uAmbientColor * albedo;

  col += phongLight(N, V, normalize(uSunDirView), uSunColor, albedo, specMul);

  vec3 Lp = uPointPosView - vViewPos;
  float d = length(Lp);
  float att = 1.0 / (uAttenuation.x + uAttenuation.y * d + uAttenuation.z * d * d);
  col += phongLight(N, V, Lp / max(d, 1e-4), uPointColor, albedo, specMul) * att;

  col += uEmissive;

  // ---------- Nevoa por distancia (casa com o horizonte do ceu) ----------
  float f = smoothstep(uFogNear, uFogFar, length(vViewPos));
  col = mix(col, uFogColor, f * 0.85);

  gl_FragColor = vec4(pow(max(col, 0.0), vec3(0.85)), uAlpha);
}
`;

/* =====================================================================
 * SKY — quad de tela cheia direto em coordenadas de recorte.
 * O raio de cada pixel e reconstruido com a base da camera (uniforms),
 * ja no ESPACO DO MODELO: ao orbitar com o arcball, sol, nuvens e
 * arco-iris giram junto com o castelo.
 * ===================================================================== */
const SKY_VERT = `
precision highp float;
attribute vec3 aPosition;
varying vec2 vNdc;
void main() {
  vNdc = aPosition.xy;                       // plane(2,2) => [-1,1]
  gl_Position = vec4(aPosition.xy, 0.999, 1.0);
}
`;

const SKY_FRAG = `
precision highp float;

varying vec2 vNdc;

uniform float uTime;
uniform float uAspect;
uniform float uTanHalfFov;
uniform float uSteps;       // qualidade do ray marching (tecla Q)
uniform vec3  uCamPos;
uniform vec3  uCamRight;
uniform vec3  uCamUp;
uniform vec3  uCamForward;
uniform vec3  uSunDir;      // aponta DA cena PARA o sol (espaco do modelo)

${GLSL_NOISE}

/* ---------- [CONCEITO: SDFs] ---------- */
float sdSphere(vec3 p, float r) { return length(p) - r; }

/* Uniao suave (smooth minimum polinomial) — funde esferas em nuvens */
float smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

/* Uma nuvem = 4 esferas fundidas por smin + base achatada.
 * Lembrete: no nosso mundo +y e PARA BAIXO. */
float cloudSDF(vec3 p, vec3 c, float s) {
  vec3 q = p - c;
  float d = sdSphere(q, 0.95 * s);
  d = smin(d, sdSphere(q - vec3( 0.95 * s,  0.10 * s,  0.15 * s), 0.62 * s), 0.45 * s);
  d = smin(d, sdSphere(q - vec3(-0.92 * s,  0.12 * s, -0.10 * s), 0.55 * s), 0.45 * s);
  d = smin(d, sdSphere(q - vec3( 0.20 * s, -0.55 * s,  0.05 * s), 0.50 * s), 0.45 * s);
  d = max(d, q.y - 0.40 * s);  // intersecao com semiespaco: base plana
  return d;
}

/* Nuvens orbitam lentamente o castelo (parallax real ao girar a cena) */
vec3 cloudPos(float baseAng, float h, float R) {
  float a = baseAng + uTime * 0.015;
  return vec3(cos(a) * R, h, sin(a) * R);
}

float sceneSDF(vec3 p) {
  float d = 1e9;
  d = min(d, cloudSDF(p, cloudPos(0.7, -820.0, 2300.0), 260.0));
  d = min(d, cloudSDF(p, cloudPos(2.8, -1020.0, 2600.0), 320.0));
  d = min(d, cloudSDF(p, cloudPos(4.9, -700.0, 2450.0), 210.0));
  return d;
}

/* Normal pelo gradiente do campo de distancia (diferencas centrais) */
vec3 sceneNormal(vec3 p) {
  float e = 6.0;
  return normalize(vec3(
    sceneSDF(p + vec3(e, 0.0, 0.0)) - sceneSDF(p - vec3(e, 0.0, 0.0)),
    sceneSDF(p + vec3(0.0, e, 0.0)) - sceneSDF(p - vec3(0.0, e, 0.0)),
    sceneSDF(p + vec3(0.0, 0.0, e)) - sceneSDF(p - vec3(0.0, 0.0, e))
  ));
}

/* Paleta cossenoidal: t=0 vermelho (42 graus) -> t=1 violeta (40 graus) */
vec3 rainbowColor(float t) {
  return 0.5 + 0.5 * cos(6.28318 * (-0.75 * t + vec3(0.0, 0.33, 0.67)));
}

void main() {
  // Raio primario reconstruido da base da camera (espaco do modelo)
  vec3 rd = normalize(uCamForward
    + uTanHalfFov * (vNdc.x * uAspect * uCamRight + vNdc.y * uCamUp));

  float elev = -rd.y;  // >0 = olhando para cima (cima = -Y)

  // Gradiente do ceu
  vec3 col = mix(vec3(0.91, 0.94, 0.97), vec3(0.45, 0.66, 0.90),
                 smoothstep(-0.05, 0.6, elev));

  // Sol: disco + halo
  vec3 sun = normalize(uSunDir);
  float sd = max(dot(rd, sun), 0.0);
  col += vec3(1.0, 0.90, 0.65) * pow(sd, 600.0) * 1.4;
  col += vec3(1.0, 0.85, 0.55) * pow(sd, 24.0) * 0.22;

  // [Fisica] Arco-iris: banda entre 40 e 42 graus do ponto antissolar
  float ca = dot(rd, -sun);
  float cOut = 0.7431;  // cos(42)
  float cIn  = 0.7660;  // cos(40)
  float tb = (ca - cOut) / (cIn - cOut);
  if (tb > 0.0 && tb < 1.0) {
    float w = smoothstep(0.0, 0.18, tb) * smoothstep(1.0, 0.82, tb);
    float horiz = smoothstep(0.02, 0.16, elev);
    col = mix(col, rainbowColor(tb), 0.32 * w * horiz);
  }

  // Neblina de neve no horizonte e abaixo dele
  col = mix(col, vec3(0.93, 0.95, 0.98), smoothstep(0.10, -0.06, elev));

  // ---------- [CONCEITO: Ray Marching / sphere tracing] ----------
  if (elev > -0.05) {
    float t = 1.0;
    float hit = -1.0;
    for (int i = 0; i < 56; i++) {
      if (float(i) >= uSteps) break;
      vec3 p = uCamPos + rd * t;
      float d = sceneSDF(p);
      if (d < 2.5) { hit = t; break; }
      t += d * 0.95;             // avanca a distancia segura (sphere tracing)
      if (t > 6500.0) break;
    }
    if (hit > 0.0) {
      vec3 p = uCamPos + rd * hit;
      vec3 n = sceneNormal(p);
      float ndl = clamp(dot(n, sun), -1.0, 1.0);
      vec3 cl = mix(vec3(0.72, 0.78, 0.88), vec3(1.04, 1.03, 1.0),
                    0.5 + 0.5 * ndl);
      cl *= 0.96 + 0.07 * vnoise(p.xz * 0.01 + p.y * 0.013);
      float fade = smoothstep(6500.0, 2500.0, hit);
      col = mix(col, cl, 0.92 * fade);
    }
  }

  gl_FragColor = vec4(col, 1.0);
}
`;
