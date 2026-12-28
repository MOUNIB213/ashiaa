// الأشعة نفسها: نقاط حيود كالتي تتركها بلورة على فيلم، وحافة العدسة، وخط المسح. طبقة شفافة فوق الصفحة.
const VS = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1., 0, 1); }`;
const FS = `#version 300 es
precision highp float; out vec4 o;
uniform vec2 uSize; uniform float uDpr, uTime, uTurn, uSpeed, uBeam, uBoot; uniform vec4 uLens; uniform vec2 uCore;
float h(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
void main() {
  vec2 p = vec2(gl_FragCoord.x, uSize.y * uDpr - gl_FragCoord.y) / uDpr;
  float ring = length(p - uLens.xy) - uLens.z, r = max(uLens.z, 1.);
  float film = max(1. - smoothstep(-.6, .6, ring), smoothstep(-.6, .6, p.y - uBeam));
  // حيود: شبكة بلورية تدور مع السكرول، ومركزها يتبع الماوس، وشدة كل نقطة متناظرة حول المركز
  vec2 q = p - uCore; float far = length(q), c = cos(uTurn), s = sin(uTurn); q = mat2(c, -s, s, c) * q;
  float gap = 47. + 5. * sin(uTurn * 2.3); vec2 cell = round(q / gap), d = q - cell * gap;
  float power = pow(h(abs(cell) + step(.5, abs(cell.yx)) * 3.), 2.4) * (.55 + .45 * sin(far / 90. - uTime * 1.1)) * exp(-far / 760.);
  float spot = exp(-dot(d, d) / (3.5 + 26. * power)) * power + .5 * exp(-pow(far - 150. - 60. * sin(uTurn), 2.) / 900.) * .06;
  float grain = h(p + fract(uTime) * 91.) - .5;
  vec3 light = vec3(.42, .78, 1.);
  vec4 inside = vec4(light * (spot * .9 + .02) + grain * .03, 0.);
  float a = spot * .34; vec4 outside = vec4(vec3(.02, .24, .38) * a, a);
  o = mix(outside, inside, film);
  // خط المسح: يضيء الورق قبله، ويترك الصفحة مكتملة خلفه
  float b = p.y - uBeam, lit = step(uBeam, uSize.y * 1.02) * uBoot;
  float up = exp(-max(-b, 0.) / (46. + 90. * uSpeed)) * step(b, 0.); o += vec4(light * up * .26, up * .20) * lit * (1. - film);
  o += vec4(vec3(.85, .97, 1.) * exp(-abs(b) / 1.3), exp(-abs(b) / 1.3) * .8) * lit; o += vec4(light * exp(-abs(b) / 16.) * .5 * film, 0) * lit;
  // العدسة: ظل خفيف حولها، وحافة زجاج يلمع جانبها
  float on = smoothstep(4., 40., uLens.z);
  float shade = exp(-max(ring, 0.) / 20.) * step(0., ring) * .3 * (1. - step(uBeam, p.y)); o += vec4(vec3(.01, .10, .17) * shade, shade) * on;
  vec2 n = normalize(p - uLens.xy + 1e-3); float shine = .5 + .5 * dot(n, normalize(vec2(-.6, -1.)));
  o += vec4(light * exp(-max(-ring, 0.) / (r * .10)) * step(ring, 0.) * (.12 + .3 * shine), 0) * on;
  float rim = smoothstep(2.4, .8, abs(ring)); o = mix(o, vec4(mix(vec3(.30, .60, .78), vec3(.96, 1., 1.), shine), 1), rim * on);
}`;

/** يعيد null إن لم يتوفر WebGL2: تبقى العدسة والفيلم، وتغيب النقاط والوهج. */
export function createRays(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: true, premultipliedAlpha: true }); if (!gl) return null;
  const p = gl.createProgram();
  for (const [t, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); }
  gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.error(gl.getAttachedShaders(p).map((s) => gl.getShaderInfoLog(s)).join('')); return null; }
  gl.useProgram(p); const u = (n) => gl.getUniformLocation(p, n), at = Object.fromEntries(['uSize', 'uDpr', 'uTime', 'uTurn', 'uSpeed', 'uBeam', 'uBoot', 'uLens', 'uCore'].map((n) => [n, u(n)]));
  let size = [1, 1], dpr = 1;
  return {
    get lost() { return gl.isContextLost(); },
    resize(w, h, ratio) { size = [w, h]; dpr = ratio; canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); canvas.style.height = `${h}px`; gl.viewport(0, 0, canvas.width, canvas.height); },
    draw({ top, time, turn, speed, beam, boot, x, y, r, core }) {
      canvas.style.transform = `translate3d(0,${top}px,0)`;
      gl.uniform2f(at.uSize, ...size); gl.uniform1f(at.uDpr, dpr); gl.uniform1f(at.uTime, time % 1000); gl.uniform1f(at.uTurn, turn); gl.uniform1f(at.uSpeed, speed);
      gl.uniform1f(at.uBeam, beam - top); gl.uniform1f(at.uBoot, boot); gl.uniform4f(at.uLens, x, y - top, r, 0); gl.uniform2f(at.uCore, core[0], core[1] - top);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
