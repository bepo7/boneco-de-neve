# Trabalho Final de Computação Gráfica — *SnowMaker & Defender*

**Integrantes:** _[preencher nomes e matrículas]_
**Link da aplicação:** _[GitHub Pages / Vercel]_
**Link do código-fonte:** _[repositório no GitHub]_

## Descrição da aplicação

Desenvolvemos um minijogo WebGL interativo em **p5.js** no qual o usuário
primeiro **constrói** um boneco de neve — arrastando os pontos de controle de
três curvas de Bézier cúbicas que definem sua silhueta, revolucionada em tempo
real numa malha 3D — e depois o **defende**, no pátio de um castelo, de ondas
de canhões que lançam bolas de fogo em arco balístico para derretê-lo. O
jogador orbita a cena com uma câmera arcball e atira bolas de neve com o mouse.
Nenhuma game engine ou material pronto foi usado: malha, câmera, iluminação,
texturas e colisões foram implementados do zero.

## Conceitos aplicados

1. **Modelagem geométrica (curvas e malhas):** o corpo do boneco não usa
   primitivas prontas — é uma **superfície de revolução** gerada de curvas de
   Bézier cúbicas editáveis (polinômios de Bernstein), com **normais exatas**
   vindas da derivada analítica da curva e UVs por comprimento de arco
   (`js/bezier.js`, `js/revolution.js`).
2. **Pipeline programável:** substituímos o pipeline fixo por *vertex* e
   *fragment shaders* próprios em GLSL (`js/shaders.js`).
3. **Iluminação e aparência:** **modelo de reflexão de Phong** completo no
   fragment shader (ambiente, difusa, especular) com luz direcional (sol) e
   luz pontual **com atenuação**; **bump mapping** em espaço tangente (TBN)
   sobre texturas de altura **procedurais** (ruído de Perlin) para a
   granulação da neve e as juntas da pedra.
4. **Transformações e câmera:** transformações **hierárquicas** (`push/pop`)
   em torres, canhões (base→yaw→pitch→cano) e braços do boneco; câmera
   **arcball** com rotações compostas pela **Fórmula de Rodrigues**
   (`js/mathutils.js`, `js/arcball.js`).
5. **Ray marching / SDFs:** o céu é renderizado por *sphere tracing* de
   **funções de distância sinalizada**, com nuvens criadas por **união suave
   (smin)** de esferas e normais pelo gradiente do campo; o arco-íris é
   gerado fisicamente a 42° do ponto antissolar (`SKY_FRAG`).
6. **Interseção e volumes envolventes:** colisões **esfera×esfera** (neve ×
   fogo × boneco) e **esfera×AABB** (neve × canhões), visualizáveis em jogo
   com a tecla B (`js/collision.js`); mira por **raio de câmera** invertendo a
   projeção em perspectiva e tiros inimigos por **balística em forma fechada**.

## Uso de IA

A IA foi utilizada como assistente de migração do protótipo anterior em
Python (py5) para JavaScript/p5.js e na estruturação das equações em GLSL
(Phong, TBN e SDFs), das quais possuímos domínio analítico — a matemática
central está coberta por testes próprios (`tests/test-math.js`).
