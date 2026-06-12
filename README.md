# SnowMaker & Defender ☃

Minijogo WebGL em **p5.js** — Trabalho Final de Computação Gráfica.

O jogador **constrói** o boneco de neve desenhando sua silhueta com curvas de
Bézier (que vira uma malha 3D por superfície de revolução) e depois **defende**
o boneco, no pátio do castelo, dos canhões de fogo que tentam derretê-lo.

## Como rodar

Não há build, dependência ou imagem externa — os shaders são strings embutidas
e as texturas são procedurais:

1. **Direto do disco:** dê duplo clique em `index.html` (usa o p5.js via CDN).
2. **Offline:** baixe <https://cdnjs.cloudflare.com/ajax/libs/p5.js/1.11.3/p5.min.js>
   para `libs/p5.min.js` — o `index.html` o encontra sozinho se o CDN faltar.
3. **Servidor local (opcional):** `python -m http.server` ou a extensão
   Live Server do VS Code, e abra `http://localhost:8000`.
4. **Publicar:** o repositório funciona como está no GitHub Pages / Vercel.

## Controles

| Fase | Entrada | Ação |
|---|---|---|
| Construção | arrastar pontos no painel | edita a silhueta (Bézier) |
| Construção | `1` `2` `3` | presets de silhueta |
| Construção | `ENTER` | revoluciona a curva e começa a defesa |
| Defesa | clique / `ESPAÇO` | atira bola de neve na mira |
| Defesa | arrastar | orbita a cena (arcball) |
| Defesa | roda do mouse | zoom |
| Defesa | `B` | mostra os volumes envolventes (debug) |
| Defesa | `Q` | qualidade do céu (ray marching) |
| Defesa | `P` / `R` / `E` | pausa / reinicia / volta ao editor |

## Mapa dos conceitos da disciplina → código

| Conceito | Onde está |
|---|---|
| **Curvas de Bézier cúbicas** (Bernstein + derivada analítica) | `js/bezier.js` (`bezier3`, `bezier3Tangent`) |
| **Superfície de revolução / geração de malha** (vértices, normais exatas, UVs por arco, TRIANGLE_STRIP) | `js/revolution.js` — até os cones (telhados, nariz) saem daqui, nada de `sphere()` no corpo do boneco |
| **Fórmula de Rodrigues + câmera Arcball** | `js/mathutils.js` (`rodrigues`) e `js/arcball.js` |
| **Pipeline programável** — vertex/fragment shaders próprios | `js/shaders.js` (`PHONG_VERT`, `PHONG_FRAG`) |
| **Modelo de iluminação de Phong** (ambiente + difusa + especular; sol direcional + luz pontual **com atenuação**) | `js/shaders.js` (`phongLight`, uniforms em `js/castle.js#bindPhong`) |
| **Texturização + Bump mapping** (base TBN, gradiente de altura perturbando a normal) | texturas procedurais em `js/textures.js`; TBN e perturbação em `PHONG_FRAG` |
| **Ray marching + SDFs** (sphere tracing, união suave `smin`, normal por gradiente) | `js/shaders.js` (`SKY_FRAG`) — nuvens; arco-íris físico a 42° do ponto antissolar |
| **Transformações hierárquicas** (`push/pop` aninhados) | `js/castle.js` (torres, ameias, bandeiras, braços com galho-filho), `js/game.js` (canhão: base→yaw→pitch→cano) |
| **Interseção / volumes envolventes** (esfera×esfera, esfera×AABB) | `js/collision.js`, usados em `js/game.js` (tecla `B` os desenha) |
| **Projeção em perspectiva invertida** (raio do mouse / raios do céu) | `sketch.js` (`mouseRay`, `cameraInModel`) |
| **Lançamento balístico em forma fechada** | `js/mathutils.js` (`solveBallistic`) |

## Testes

A matemática pura (Rodrigues, Bézier, colisões, balística, base de câmera)
tem testes que rodam sem navegador:

```
node tests/test-math.js
```

## Estrutura

```
index.html          ordem de carga dos scripts (sem módulos → roda de file://)
css/style.css
sketch.js           integração: céu → cena 3D → HUD; entrada do usuário
js/mathutils.js     vec3/mat3, Rodrigues, base de câmera, balística
js/bezier.js        Bézier cúbica + perfil do boneco (3 segmentos)
js/revolution.js    malha de revolução (+ cone unitário próprio)
js/arcball.js       câmera arcball (rotação composta por Rodrigues)
js/shaders.js       GLSL: Phong+bump e céu por ray marching (SDF)
js/textures.js      texturas procedurais (Perlin) de neve e pedra
js/collision.js     esfera×esfera, esfera×AABB
js/castle.js        castelo, boneco (rosto adaptativo), nevasca, materiais
js/game.js          ondas, canhões, projéteis, pontuação
js/editor.js        editor 2D da silhueta (fase de construção)
js/hud.js           sobreposição 2D (mira, vida, placar, mensagens)
tests/test-math.js  testes em Node da matemática pura
DOCUMENTO.md        rascunho do documento de entrega (1 página)
```

## Notas de implementação

- Convenção de espaço: chão em `y = 0` e **“para cima” é −Y** (o p5 desenha o
  eixo Y da tela para baixo); comentado em `js/mathutils.js`.
- O céu é desenhado primeiro num quad de tela cheia **direto em coordenadas de
  recorte**, com profundidade desligada; os raios usam a base da câmera **no
  espaço do modelo**, então sol/nuvens/arco-íris giram junto com o arcball e a
  luz do Phong coincide com o sol do céu.
- O rosto/chapéu/braços do boneco se reposicionam sozinhos quando a silhueta
  muda: as alturas são frações da altura total e os raios são amostrados do
  próprio perfil (`profileRadiusAtY`).
