// Small WebGL2 renderer: ten strips in one draw call, one ball, one wall that only shows colour and shadow.
import { N, COUNT } from './ribbon.js';

const META = 3;                 // extra texels per strip: position, rotation, size
const WIDTH = N + 1 + META;
export const VIEW_H = 10;       // world units visible from top to bottom at z = 0
export const CAM = 17;          // camera distance

const STRIP = `
uniform sampler2D uData;
vec4 cell(int i, int k) { return texelFetch(uData, ivec2(i, k), 0); }
mat3 turn(vec3 r) {
  float a = cos(r.x), b = sin(r.x), c = cos(r.y), d = sin(r.y), e = cos(r.z), f = sin(r.z);
  mat3 Y = mat3(a, 0., -b, 0., 1., 0., b, 0., a);
  mat3 X = mat3(1., 0., 0., 0., c, d, 0., -d, c);
  mat3 Z = mat3(e, f, 0., -f, e, 0., 0., 0., 1.);
  return Y * X * Z;
}
void strip(vec3 a, out vec3 world, out vec3 normal, out vec2 face, out float hot) {
  int i = int(a.x), code = int(a.y), k = int(a.z);
  vec4 p = cell(i, k), m0 = cell(${N + 1}, k), m1 = cell(${N + 2}, k), m2 = cell(${N + 3}, k);
  int side = code / 4, corner = code - side * 4;
  vec3 along = vec3(cos(p.w), sin(p.w), 0.), n = vec3(-along.y, along.x, 0.), z = vec3(0., 0., 1.);
  float t = m2.y * .5, w = m2.x * .5, s, d; vec3 nn;
  float u = (corner == 1 || corner == 2) ? 1. : -1.;
  if (side == 0) { s = 1.; d = u; nn = n; }
  else if (side == 1) { s = -1.; d = u; nn = -n; }
  else if (side == 2) { s = u; d = 1.; nn = z; }
  else if (side == 3) { s = u; d = -1.; nn = -z; }
  else { s = (corner < 2) ? -1. : 1.; d = u; nn = (side == 4) ? -along : along; }
  mat3 R = turn(m1.xyz);
  world = m0.xyz + R * (p.xyz + n * t * s + z * w * d);
  normal = R * nn; face = vec2(float(side), d); hot = m2.z;
}`;

const LIGHT = `
uniform highp sampler2DShadow uShadow; uniform mat4 uLight; uniform vec3 uSun; uniform float uTexel;
const vec2 DISK[12] = vec2[12](vec2(-.326,-.406),vec2(-.840,-.074),vec2(-.696,.457),vec2(-.203,.621),vec2(.962,-.195),vec2(.473,-.480),vec2(.519,.767),vec2(.185,-.893),vec2(.507,.064),vec2(.896,.412),vec2(-.322,-.933),vec2(-.792,-.598));
float lit(vec3 p, float radius, float bias, float spin) {
  vec4 q = uLight * vec4(p, 1.); vec3 c = q.xyz * .5 + .5;
  if (c.x < 0. || c.x > 1. || c.y < 0. || c.y > 1.) return 1.;
  float a = 0.; mat2 r = mat2(cos(spin), sin(spin), -sin(spin), cos(spin));
  for (int i = 0; i < 12; i++) a += texture(uShadow, vec3(c.xy + r * DISK[i] * radius * uTexel, c.z - bias));
  return a / 12.;
}
float noise(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }`;

// The opening project comes in front of its neighbours without moving on screen.
const FRONT = `void front(float f) { gl_Position.z = mix(gl_Position.z, (gl_Position.z + gl_Position.w) * .02 - gl_Position.w, f); }`;

const V = {
  strip: `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
layout(location=0) in vec3 a; uniform mat4 uCamera; uniform float uHero, uFront; out vec3 vP; out vec3 vN; out vec2 vF; out float vHot; flat out float vK;
${STRIP}
${FRONT}
void main() { vec3 w, n; strip(a, w, n, vF, vHot); vP = w; vN = n; vK = a.z; gl_Position = uCamera * vec4(w, 1.); if (abs(a.z - uHero) < .5) front(uFront); }`,
  stripDepth: `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
layout(location=0) in vec3 a; uniform mat4 uLight;
${STRIP}
void main() { vec3 w, n; vec2 f; float h; strip(a, w, n, f, h); gl_Position = uLight * vec4(w, 1.); }`,
  ball: `#version 300 es
precision highp float; layout(location=0) in vec3 a; uniform mat4 uCamera; uniform vec4 uBall; uniform float uFront; out vec3 vP; out vec3 vN;
${FRONT}
void main() { vN = a; vP = uBall.xyz + a * uBall.w; gl_Position = uCamera * vec4(vP, 1.); front(uFront); }`,
  wall: `#version 300 es
precision highp float; layout(location=0) in vec2 a; void main() { gl_Position = vec4(a, 1., 1.); }`
};
const F = {
  depth: `#version 300 es
precision mediump float; void main() {}`,
  strip: `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vP; in vec3 vN; in vec2 vF; in float vHot; flat in float vK; out vec4 color;
uniform vec3 uGround, uEye, uIn; uniform vec3 uIris; uniform float uHero, uTop;
${LIGHT}
void main() {
  if (abs(vK - uHero) > .5 && (gl_FragCoord.y > uTop || distance(gl_FragCoord.xy, uIris.xy) < uIris.z)) discard;
  vec3 n = normalize(vN), e = normalize(uEye - vP);
  float side = floor(vF.x + .5);
  bool inner = side == 0.;
  float nl = dot(n, uSun);
  float sh = nl > 0. ? lit(vP + n * .03, 2.2, .0012, 6.283 * noise(gl_FragCoord.xy)) : 0.;
  float key = max(nl, 0.) * sh;
  float up = n.y * .5 + .5;
  vec3 sky = mix(uGround * .55, mix(uGround, vec3(1.), .62), up);
  float deep = (side < 2.) ? mix(.62, 1., smoothstep(-1.1, .9, vF.y)) : 1.;
  vec3 base = inner ? uIn : vec3(.985, .99, 1.);
  if (side == 2.) base = vec3(1.);
  vec3 c = base * (sky * .62 * deep + vec3(1.02, 1., .97) * key * .86 + .06);
  float gloss = pow(max(dot(reflect(-uSun, n), e), 0.), 24.) * sh * .16;
  c += gloss; c = mix(c, min(c * 1.12 + .04, vec3(1.)), vHot);
  color = vec4(min(c, vec3(1.)), 1.);
}`,
  ball: `#version 300 es
precision highp float; in vec3 vP; in vec3 vN; out vec4 color; uniform vec3 uGround, uEye, uSun; uniform vec3 uIris;
void main() {
  if (uIris.z > 0. && distance(gl_FragCoord.xy, uIris.xy) < uIris.z) discard;
  vec3 n = normalize(vN), e = normalize(uEye - vP), r = reflect(-e, n);
  float edge = pow(1. - max(dot(n, e), 0.), 3.);
  vec3 c = vec3(.018, .026, .06) + uGround * (.05 + .55 * edge) * (.45 + .55 * n.y);
  vec2 q = vec2(dot(r, normalize(vec3(.86, 0., .5))), dot(r, normalize(vec3(-.2, .78, -.5))));
  float pane = smoothstep(.02, .06, dot(r, uSun) - .8) ;
  c += vec3(.95, .97, 1.) * pane * .92;
  color = vec4(c, 1.);
}`,
  wall: `#version 300 es
precision highp float; precision highp sampler2DShadow; out vec4 color;
uniform vec3 uC0, uC1, uC2, uC3, uShade, uEye; uniform vec3 uW1, uW2; uniform vec3 uIris; uniform vec4 uRoom; uniform vec4 uSize; uniform float uWall, uDark, uPaint, uSoft, uFoot;
${LIGHT}
void main() {
  vec2 px = gl_FragCoord.xy, ndc = (px / uSize.xy) * 2. - 1.;
  vec3 dir = vec3(ndc.x * uSize.z, ndc.y * uSize.w, -uEye.z);
  vec3 p = uEye + dir * ((uWall - uEye.z) / dir.z);
  float g = noise(px);
  float s = (1. - lit(p, uSoft, .001, 6.283 * g)) * uDark;
  if (uIris.z > 0. && uIris.z < 90000. && distance(px, uIris.xy) < uIris.z) s = 0.;
  vec3 c = uC0;
  c = mix(c, uC1, smoothstep(.75, -.75, distance(px, uW1.xy) - uW1.z));
  c = mix(c, uC2, smoothstep(.75, -.75, distance(px, uW2.xy) - uW2.z));
  vec3 shade = uShade;
  if (px.y < uFoot) { c = uC3; shade = uC3 * .3; }
  c += (g - .5) / 255.;
  color = uPaint > .5 ? vec4(mix(c, shade, s), 1.) : vec4(uShade * s, s);
  // The pupil is painted here until the page behind it has appeared.
  if (uRoom.a > 0.) color = mix(color, vec4(uRoom.rgb * uRoom.a, uRoom.a), smoothstep(.75, -.75, distance(px, uIris.xy) - uIris.z));
}`
};

export function createRenderer(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
  if (!gl) return null;
  const link = (v, f) => {
    const p = gl.createProgram();
    for (const [type, text] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) {
      const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const at = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; at[n] = gl.getUniformLocation(p, n); }
    return { p, at };
  };
  const prog = {
    strip: link(V.strip, F.strip), stripDepth: link(V.stripDepth, F.depth), ball: link(V.ball, F.ball),
    ballDepth: link(V.ball, F.depth), wall: link(V.wall, F.wall)
  };

  function mesh(verts, size, index) {
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, size, gl.FLOAT, false, 0, 0);
    if (index) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(index), gl.STATIC_DRAW); }
    gl.bindVertexArray(null);
    return { vao, count: index ? index.length : verts.length / size };
  }
  const sv = [], si = [];
  for (let k = 0; k < COUNT; k++) {
    for (let side = 0; side < 4; side++) {
      const first = sv.length / 3;
      for (let i = 0; i <= N; i++) sv.push(i, side * 4, k, i, side * 4 + 1, k);
      for (let i = 0; i < N; i++) { const a = first + 2 * i; si.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    for (const [side, i] of [[4, 0], [5, N]]) {
      const a = sv.length / 3;
      for (let c = 0; c < 4; c++) sv.push(i, side * 4 + c, k);
      si.push(a, a + 1, a + 2, a, a + 2, a + 3);
    }
  }
  const strips = mesh(sv, 3, si);
  const bv = [], bi = [], RINGS = 28, SEG = 44;
  for (let i = 0; i <= RINGS; i++) for (let j = 0; j <= SEG; j++) {
    const a = Math.PI * i / RINGS, b = 2 * Math.PI * j / SEG;
    bv.push(Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b));
    if (i < RINGS && j < SEG) { const q = i * (SEG + 1) + j; bi.push(q, q + SEG + 1, q + 1, q + 1, q + SEG + 1, q + SEG + 2); }
  }
  const ball = mesh(bv, 3, bi);
  const wall = mesh([-1, -1, 3, -1, -1, 3], 2);

  const data = new Float32Array(WIDTH * COUNT * 4);
  const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, WIDTH, COUNT, 0, gl.RGBA, gl.FLOAT, data);
  for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST);
  for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);

  const MAP = 1536;
  const depth = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, depth);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, MAP, MAP, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
  for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR);
  for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
  const target = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, target);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
  gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  const sunRaw = [-0.42, 0.72, 0.9], len = Math.hypot(...sunRaw), sun = sunRaw.map((v) => v / len);
  let camera, light, size = [1, 1, 1, 1];
  function resize(w, h, dpr) {
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    const halfH = VIEW_H / 2, halfW = halfH * w / h, near = 1, far = 60;
    size = [canvas.width, canvas.height, halfW, halfH];
    const a = CAM / halfW, b = CAM / halfH, c = (far + near) / (near - far), d = 2 * far * near / (near - far);
    camera = new Float32Array([a, 0, 0, 0, 0, b, 0, 0, 0, 0, c, -1, 0, 0, d - c * CAM, CAM]);
    // Light box: x axis is horizontal, y completes the frame, z runs along the sun.
    const rx = Math.hypot(sun[0], sun[2]), X = [sun[2] / rx, 0, -sun[0] / rx];
    const Y = [sun[1] * X[2] - sun[2] * X[1], sun[2] * X[0] - sun[0] * X[2], sun[0] * X[1] - sun[1] * X[0]];
    const ex = halfW + 2.6, ey = 8, ez = 20;
    light = new Float32Array([X[0] / ex, Y[0] / ey, -sun[0] / ez, 0, X[1] / ex, Y[1] / ey, -sun[1] / ez, 0, X[2] / ex, Y[2] / ey, -sun[2] / ez, 0, 0, 0, 0, 1]);
  }

  gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
  function draw(s) {
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, WIDTH, COUNT, gl.RGBA, gl.FLOAT, data);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null);

    gl.bindFramebuffer(gl.FRAMEBUFFER, target); gl.viewport(0, 0, MAP, MAP); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(prog.stripDepth.p); gl.uniformMatrix4fv(prog.stripDepth.at.uLight, false, light); gl.uniform1i(prog.stripDepth.at.uData, 0);
    gl.bindVertexArray(strips.vao); gl.drawElements(gl.TRIANGLES, strips.count, gl.UNSIGNED_SHORT, 0);
    if (s.ball[3] > 0.001) {
      gl.useProgram(prog.ballDepth.p); gl.uniformMatrix4fv(prog.ballDepth.at.uCamera, false, light); gl.uniform4fv(prog.ballDepth.at.uBall, s.ball);
      gl.bindVertexArray(ball.vao); gl.drawElements(gl.TRIANGLES, ball.count, gl.UNSIGNED_SHORT, 0);
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, depth);
    const shared = (q) => {
      gl.useProgram(q.p); const u = q.at;
      gl.uniform3f(u.uEye, 0, 0, CAM); gl.uniform3fv(u.uIris, s.iris);
      if (u.uShadow) { gl.uniform1i(u.uShadow, 1); gl.uniformMatrix4fv(u.uLight, false, light); gl.uniform1f(u.uTexel, 1 / MAP); }
      if (u.uSun) gl.uniform3fv(u.uSun, sun);
      if (u.uCamera) gl.uniformMatrix4fv(u.uCamera, false, camera);
      if (u.uGround) gl.uniform3fv(u.uGround, s.ground);
      return u;
    };
    gl.depthMask(false);
    let u = shared(prog.wall);
    gl.uniform3fv(u.uC0, s.c0); gl.uniform3fv(u.uC1, s.c1); gl.uniform3fv(u.uC2, s.c2); gl.uniform3fv(u.uShade, s.shade);
    gl.uniform3fv(u.uW1, s.w1); gl.uniform3fv(u.uW2, s.w2); gl.uniform4fv(u.uSize, size);
    gl.uniform1f(u.uWall, s.wall); gl.uniform1f(u.uDark, s.dark); gl.uniform1f(u.uPaint, s.paint ? 1 : 0); gl.uniform1f(u.uSoft, s.soft);
    gl.uniform3fv(u.uC3, s.c3); gl.uniform1f(u.uFoot, s.foot); gl.uniform4fv(u.uRoom, s.room);
    gl.bindVertexArray(wall.vao); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthMask(true);

    u = shared(prog.strip); gl.uniform1i(u.uData, 0); gl.uniform3fv(u.uIn, s.inside); gl.uniform1f(u.uHero, s.hero); gl.uniform1f(u.uFront, s.front); gl.uniform1f(u.uTop, s.top);
    gl.bindVertexArray(strips.vao); gl.drawElements(gl.TRIANGLES, strips.count, gl.UNSIGNED_SHORT, 0);
    if (s.ball[3] > 0.001) {
      u = shared(prog.ball); gl.uniform4fv(u.uBall, s.ball); gl.uniform1f(u.uFront, s.front);
      gl.bindVertexArray(ball.vao); gl.drawElements(gl.TRIANGLES, ball.count, gl.UNSIGNED_SHORT, 0);
    }
    gl.bindVertexArray(null);
  }

  // Writes one strip: centre points, tangent per node, then placement.
  const rowSize = WIDTH * 4;
  function setStrip(k, pts, depths, angles, ax, ay, pose) {
    let o = k * rowSize;
    for (let i = 0; i <= N; i++, o += 4) {
      data[o] = pts[2 * i] - ax; data[o + 1] = pts[2 * i + 1] - ay; data[o + 2] = depths[i];
      data[o + 3] = i === 0 ? angles[0] : i === N ? angles[N - 1] : (angles[i - 1] + angles[i]) / 2;
    }
    data[o] = pose.x; data[o + 1] = pose.y; data[o + 2] = pose.z; data[o + 3] = 1;
    data[o + 4] = pose.yaw; data[o + 5] = pose.pitch; data[o + 6] = pose.roll; data[o + 7] = 0;
    data[o + 8] = pose.w; data[o + 9] = pose.t; data[o + 10] = pose.hot || 0; data[o + 11] = 0;
  }
  return { gl, draw, resize, setStrip, data, rowSize };
}
