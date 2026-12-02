'use strict';

const stage = document.querySelector('#stage');
const surface = document.querySelector('#rose');
const sparks = document.querySelector('#sparks');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const compactRenderer = matchMedia('(pointer: coarse), (max-width: 650px)');

const TAU = Math.PI * 2;
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - 2 * t);
const unit = v => {
  const length = Math.hypot(...v) || 1;
  return v.map(value => value / length);
};
const sub = (a, b) => a.map((v, i) => v - b[i]);
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0]
];

let seed = 92071;
function random() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
}

const petals = [];
const foliage = [];
function mesh(rows, columns, shape, color, destination) {
  const vertices = [];
  const triangles = [];
  function sample(u, v, phase) {
    const point = shape(u, v, phase);
    const tangent = sub(shape(u + .001, v, phase), shape(u - .001, v, phase));
    const side = sub(shape(u, v + .001, phase), shape(u, v - .001, phase));
    return [point, unit(cross(tangent, side))];
  }
  for (let row = 0; row <= rows; row++) {
    for (let col = 0; col <= columns; col++) {
      const u = row / rows * .998 + .001;
      const v = col / columns * 2 - 1;
      const [from, normalFrom] = sample(u, v, 0);
      const [to, normalTo] = sample(u, v, 1);
      vertices.push({ from, to, normalFrom, normalTo, u, v, color });
      if (row < rows && col < columns) {
        const i = row * (columns + 1) + col;
        triangles.push(i, i + columns + 1, i + 1, i + 1, i + columns + 1, i + columns + 2);
      }
    }
  }
  destination.push({ vertices, triangles });
}

// Each layer has its own silhouette, lift, curl and spoke angle.
const layers = [
  { count: 6, root: .20, radius: 1.09, lift: .40, width: .64, angle: .76 },
  { count: 6, root: .16, radius: .89, lift: .60, width: .51, angle: .28 },
  { count: 6, root: .11, radius: .68, lift: .76, width: .40, angle: .78 },
  { count: 5, root: .08, radius: .47, lift: .86, width: .30, angle: .27 },
  { count: 4, root: .05, radius: .32, lift: .89, width: .23, angle: .89 },
  { count: 4, root: .018, radius: .19, lift: .85, width: .15, angle: .16 }
];
layers.forEach((layer, ring) => {
  for (let i = 0; i < layer.count; i++) {
    const angle = i / layer.count * TAU + layer.angle + (random() - .5) * .22;
    const size = .9 + random() * .18;
    const twist = (random() - .25) * .47;
    const curl = .10 + random() * .08;
    const variation = .79 + random() * .27 + ring * .025;
    mesh(14, 10, (u, v, open) => {
      const wide = Math.pow(clamp(Math.sin(u * Math.PI * .83)), .81);
      const width = layer.width * size * wide * (1 + .09 * v);
      const radius = layer.root + size * (
        lerp(layer.radius * .72, layer.radius, open) * Math.pow(u, 1.02)
        - (1 - open * .70) * (ring < 2 ? .25 : .16) * Math.pow(u, 5)
      );
      const tip = Math.pow(u, 3.8);
      const folds = Math.sin(v * 5 + angle * 4) * .014 + Math.cos(v * 10 - angle) * .006;
      const y = .27 + size * (
        lerp(layer.lift + (ring < 3 ? .20 : .03), layer.lift, open) * Math.sin(u * 1.42)
        - open * curl * Math.pow(u, 5)
        + (open * .16 + .10) * v * v * Math.sin(u * Math.PI * .88)
        + folds * tip - .068 * v * v * tip
      );
      const theta = angle + u * twist;
      const lateral = v * width;
      const rolled = radius - Math.abs(v) ** 1.7 * wide * (.11 + layer.radius * .18);
      return [
        Math.cos(theta) * rolled - Math.sin(theta) * lateral,
        y,
        Math.sin(theta) * rolled + Math.cos(theta) * lateral
      ];
    }, [variation, 0], petals);
  }
});

function stemX(y) { return .085 * Math.sin(y * 2.0) - .044 * y; }
mesh(22, 10, (u, v) => {
  const y = .31 - 1.88 * u;
  const radius = .035 * (1 - u * .59);
  return [stemX(y) + radius * Math.cos(v * Math.PI), y, radius * Math.sin(v * Math.PI)];
}, [.72, 1], foliage);

function leaf(y, angle, length, width, lift, variation) {
  mesh(12, 8, (u, v) => {
    const silhouette = Math.pow(clamp(Math.sin(u * Math.PI)), .88);
    const tooth = Math.sin(u * 105) * .06 * Math.pow(v, 4);
    const side = v * width * silhouette * (1 + tooth);
    const r = u * length;
    return [
      stemX(y) + Math.cos(angle) * r - Math.sin(angle) * side,
      y + lift * u + .20 * Math.sin(u * 2.85) - .15 * v * v * silhouette + v * u * .18 * silhouette,
      Math.sin(angle) * r + Math.cos(angle) * side
    ];
  }, [variation, 2], foliage);
}
leaf(-.61, 2.84, .71, .16, .22, .81);
leaf(-.95, .22, .69, .16, .19, 1.12);
leaf(-.37, -1.06, .48, .11, .18, .67);
for (let i = 0; i < 5; i++) leaf(.21, i * TAU / 5 + .41, .37, .065, .02, .76);

const vertexShader = `
attribute vec3 aFrom, aTo, aNormalFrom, aNormalTo;
attribute vec4 aDetail;
uniform vec2 uSize;
uniform vec2 uTurn;
uniform float uOpen, uFocal;
varying vec3 vNormal, vPoint;
varying vec4 vDetail;
vec3 turn(vec3 p) { return vec3(p.x*uTurn.x+p.z*uTurn.y,p.y,p.z*uTurn.x-p.x*uTurn.y); }
void main() {
  vec3 p = turn(mix(aFrom, aTo, uOpen));
  vNormal = turn(mix(aNormalFrom, aNormalTo, uOpen));
  vPoint = p;
  vDetail = aDetail;
  float y = .927*p.y-.375*p.z;
  float d = 5.5-(.375*p.y+.927*p.z);
  vec2 xy = vec2(p.x,y+.020*d)*uFocal*2.0/uSize;
  gl_Position = vec4(xy, d*1.03-.28, d);
}
`;

const fragmentShader = `
precision mediump float;
uniform float uOpacity;
varying vec3 vNormal, vPoint;
varying vec4 vDetail;
void main() {
  vec3 n = normalize(vNormal);
  vec3 eye = normalize(vec3(0.,2.06,5.10)-vPoint);
  if(dot(n,eye)<0.) n=-n;
  vec3 key = normalize(vec3(-.76, .91, .58));
  vec3 fill = normalize(vec3(.88, .45, .20));
  float lit = max(0., dot(n,key));
  float reflected = max(0., dot(n,fill));
  float rim = pow(1.-abs(dot(n,eye)),3.5);
  float velvet = pow(max(0.,dot(n,normalize(eye+key))),17.);
  float u = vDetail.x;
  float v = vDetail.y;
  float tip = smoothstep(.74,1.,u);
  float lip = smoothstep(.88,1.,u);
  float grain = sin(v*91.+u*25.)*sin(u*130.+v*16.)*.022;
  float veins = sin(v*68./(.55+u)+u*8.)*.014;
  vec3 color;
  if (vDetail.w < .5) {
    vec3 base = mix(vec3(.20,.006,.030), vec3(.57,.018,.091), smoothstep(.12,.87,u));
    color = base * (.49 + .96*lit + .30*reflected + grain + veins) * vDetail.z;
    color += vec3(.27,.071,.074)*tip*lit + vec3(.42,.14,.145)*lip*(.35+rim)*(.44+lit);
    color += vec3(.29,.055,.087)*velvet + vec3(.25,.024,.058)*rim*(.25+reflected);
  } else {
    float ridge = exp(-abs(v)*27.) * step(1.5,vDetail.w);
    color = vec3(.095,.19,.068)*(.32+.84*lit+.22*reflected)*vDetail.z;
    color += vec3(.16,.15,.062)*(ridge*.45+rim*.37+velvet*.25+grain);
    color *= 1.-tip*.34;
  }
  gl_FragColor=vec4(color*uOpacity,uOpacity);
}
`;

const allMeshes = [...foliage, ...petals];

function createWebGL(canvas) {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: true, powerPreference: 'low-power' });
  if (!gl) return null;

  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    return shader;
  }

  const program = gl.createProgram();
  const vertex = compile(gl.VERTEX_SHADER, vertexShader);
  const fragment = compile(gl.FRAGMENT_SHADER, fragmentShader);
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);

  const data = [];
  const indices = [];
  for (const { vertices, triangles } of allMeshes) {
    const start = data.length / 16;
    vertices.forEach(({ from, to, normalFrom, normalTo, u, v, color }) => {
      data.push(...from, ...to, ...normalFrom, ...normalTo, u, v, ...color);
    });
    triangles.forEach(index => indices.push(start + index));
  }

  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
  [['aFrom', 3, 0], ['aTo', 3, 3], ['aNormalFrom', 3, 6], ['aNormalTo', 3, 9], ['aDetail', 4, 12]]
    .forEach(([name, size, offset]) => {
      const loc = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 64, offset * 4);
    });
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);
  gl.enable(gl.DEPTH_TEST);

  const uniforms = Object.fromEntries(['Size', 'Turn', 'Open', 'Focal', 'Opacity']
    .map(name => [name, gl.getUniformLocation(program, 'u' + name)]));
  return (angle, open, opacity) => {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform2f(uniforms.Size, width, height);
    gl.uniform2f(uniforms.Turn, Math.cos(angle), Math.sin(angle));
    gl.uniform1f(uniforms.Open, open);
    gl.uniform1f(uniforms.Focal, focal);
    gl.uniform1f(uniforms.Opacity, opacity);
    gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0);
  };
}

let width = 1;
let height = 1;
let focal = 1;
let ratio = 1;
let rendererRevision = 0;
function project(p, cos, sin) {
  const x = p[0] * cos + p[2] * sin;
  const z = p[2] * cos - p[0] * sin;
  const d = 5.5 - (.375 * p[1] + .927 * z);
  return [
    width * .5 + x * focal / d,
    height * .48 - (.927 * p[1] - .375 * z) * focal / d,
    d
  ];
}

function createSoftware(canvas) {
  const ctx = canvas.getContext('2d');
  const raster = document.createElement('canvas');
  const pixels = raster.getContext('2d', { alpha: true });
  const vertices = allMeshes.flatMap(mesh => mesh.vertices);
  const triangles = allMeshes.flatMap(({ vertices, triangles }) => triangles.map(i => vertices[i]));
  const sceneLight = unit([-.76, .91, .58]);
  const bounceLight = unit([.88, .45, .20]);
  const eye = unit([0, .38, .93]);
  const halfLight = unit(eye.map((value, i) => value + sceneLight[i]));
  const dot = (x, y, z, light) => x * light[0] + y * light[1] + z * light[2];
  for (const vertex of vertices) {
    vertex.screen = [0, 0, 0];
    vertex.tint = [0, 0, 0];
    vertex.ridge = vertex.color[1] === 2 ? Math.exp(-Math.abs(vertex.v) * 27) : 0;
    vertex.tip = ease(clamp((vertex.u - .74) / .26));
    vertex.lip = ease(clamp((vertex.u - .88) / .12));
    vertex.wash = ease(clamp((vertex.u - .12) / .75));
  }
  let frame;
  let depthBuffer;
  let lastPaint = -Infinity;
  let priorWidth = 0;
  let priorHeight = 0;
  let priorOpacity = -1;

  function colorVertex(vertex, open, cos, sin) {
    const { normalFrom: from, normalTo: to, tint } = vertex;
    const nx = lerp(from[0], to[0], open);
    let y = lerp(from[1], to[1], open);
    const nz = lerp(from[2], to[2], open);
    let x = nx * cos + nz * sin;
    let z = nz * cos - nx * sin;
    const length = Math.sqrt(x * x + y * y + z * z) || 1;
    const facing = dot(x, y, z, eye);
    const direction = (facing < 0 ? -1 : 1) / length;
    x *= direction;
    y *= direction;
    z *= direction;
    const lit = Math.max(0, dot(x, y, z, sceneLight));
    const bounce = Math.max(0, dot(x, y, z, bounceLight));
    const rim = Math.max(0, 1 - Math.abs(facing) / length) ** 3.5;
    const glint = Math.max(0, dot(x, y, z, halfLight)) ** 17;
    const [variation, material] = vertex.color;
    if (material === 0) {
      const { tip, wash } = vertex;
      const lip = vertex.lip * (.35 + rim) * (.44 + lit);
      const shade = (.49 + .96 * lit + .30 * bounce) * variation;
      tint[0] = (lerp(.20, .57, wash) * shade + .27 * tip * lit + .42 * lip + .29 * glint + .25 * rim * (.25 + bounce)) * 255;
      tint[1] = (lerp(.006, .018, wash) * shade + .071 * tip * lit + .14 * lip + .055 * glint + .024 * rim) * 255;
      tint[2] = (lerp(.030, .091, wash) * shade + .074 * tip * lit + .145 * lip + .087 * glint + .058 * rim) * 255;
    } else {
      const shade = (.32 + .84 * lit + .22 * bounce) * variation;
      const light = vertex.ridge * .45 + rim * .37 + glint * .25;
      tint[0] = 24 * shade + 41 * light;
      tint[1] = 48 * shade + 38 * light;
      tint[2] = 17 * shade + 16 * light;
    }
  }

  function paintTriangle(a, b, c, w, h) {
    const [ax, ay, az] = a.screen;
    const [bx, by, bz] = b.screen;
    const [cx, cy, cz] = c.screen;
    const abx = bx - ax;
    const aby = by - ay;
    const acx = cx - ax;
    const acy = cy - ay;
    const area = abx * acy - acx * aby;
    if (Math.abs(area) < .005) return;
    const minX = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
    const maxX = Math.min(w - 1, Math.ceil(Math.max(ax, bx, cx)));
    const minY = Math.max(0, Math.floor(Math.min(ay, by, cy)));
    const maxY = Math.min(h - 1, Math.ceil(Math.max(ay, by, cy)));
    const dxB = acy / area;
    const dxC = -aby / area;
    const [ar, ag, ab] = a.tint;
    const [br, bg, bb] = b.tint;
    const [cr, cg, cb] = c.tint;
    const rgba = frame.data;
    for (let y = minY; y <= maxY; y++) {
      const py = y + .5 - ay;
      const px = minX + .5 - ax;
      let wb = (px * acy - py * acx) / area;
      let wc = (py * abx - px * aby) / area;
      for (let x = minX; x <= maxX; x++, wb += dxB, wc += dxC) {
        const wa = 1 - wb - wc;
        if (wa < 0 || wb < 0 || wc < 0) continue;
        const i = y * w + x;
        const z = wa * az + wb * bz + wc * cz;
        if (z >= depthBuffer[i]) continue;
        depthBuffer[i] = z;
        rgba[i * 4] = ar * wa + br * wb + cr * wc;
        rgba[i * 4 + 1] = ag * wa + bg * wb + cg * wc;
        rgba[i * 4 + 2] = ab * wa + bb * wb + cb * wc;
        rgba[i * 4 + 3] = 255;
      }
    }
  }

  return (angle, open, opacity, now) => {
    if (opacity !== priorOpacity) {
      canvas.style.opacity = String(opacity);
      priorOpacity = opacity;
    }
    if (opacity <= 0) return;
    if (now - lastPaint < (compactRenderer.matches ? 41 : 33) && width === priorWidth && height === priorHeight) return;
    lastPaint = now;
    priorWidth = width;
    priorHeight = height;
    const scale = compactRenderer.matches
      ? Math.min(1, 540 / Math.max(width, height))
      : Math.min(1.15, 760 / Math.max(width, height));
    const w = Math.max(1, Math.round(width * scale));
    const h = Math.max(1, Math.round(height * scale));
    if (!frame || raster.width !== w || raster.height !== h) {
      raster.width = w;
      raster.height = h;
      frame = pixels.createImageData(w, h);
      depthBuffer = new Float32Array(w * h);
    }
    frame.data.fill(0);
    depthBuffer.fill(Infinity);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const xScale = w / width;
    const yScale = h / height;
    for (const vertex of vertices) {
      const { from, to, screen } = vertex;
      const px = lerp(from[0], to[0], open);
      const py = lerp(from[1], to[1], open);
      const pz = lerp(from[2], to[2], open);
      const x = px * cos + pz * sin;
      const z = pz * cos - px * sin;
      const distance = 5.5 - (.375 * py + .927 * z);
      screen[0] = (width * .5 + x * focal / distance) * xScale;
      screen[1] = (height * .48 - (.927 * py - .375 * z) * focal / distance) * yScale;
      screen[2] = distance;
      colorVertex(vertex, open, cos, sin);
    }
    for (let i = 0; i < triangles.length; i += 3) {
      paintTriangle(triangles[i], triangles[i + 1], triangles[i + 2], w, h);
    }
    pixels.putImageData(frame, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(raster, 0, 0, canvas.width, canvas.height);
  };
}

let modelCanvas = surface;
let drawModel;
function useSoftware() {
  const replacement = document.createElement('canvas');
  replacement.id = surface.id;
  replacement.setAttribute('aria-hidden', 'true');
  modelCanvas.replaceWith(replacement);
  modelCanvas = replacement;
  drawModel = createSoftware(modelCanvas);
  rendererRevision++;
  resize();
}
try {
  drawModel = createWebGL(surface);
} catch {
  // Some mobile browsers reserve the context but cannot compile the shader.
}
if (!drawModel) useSoftware();
surface.addEventListener('webglcontextlost', event => {
  event.preventDefault();
  if (modelCanvas === surface) useSoftware();
});

const flecks = Array.from({ length: 560 }, (_, index) => {
  const group = index % 5 === 0 ? foliage : petals;
  const target = group[Math.floor(random() * group.length)].vertices;
  const vertex = target[Math.floor(random() * target.length)];
  return {
    target: vertex.from, angle: random() * TAU, orbit: .32 + random() * 2.65,
    rise: (random() - .5) * 3.7, color: Math.floor(random() * 3),
    speed: .4 + random(), start: random() * .3, size: .38 + Math.pow(random(), 2) * 1.45,
    offset: random() * 4
  };
});
const moteColors = ['#ffe6a7', '#edb26b', '#c17043'];
const particles = sparks.getContext('2d');
const glows = moteColors.map(color => {
  const glow = document.createElement('canvas');
  glow.width = glow.height = 32;
  const context = glow.getContext('2d');
  const gradient = context.createRadialGradient(16, 16, 1, 16, 16, 16);
  gradient.addColorStop(0, color);
  gradient.addColorStop(.12, color + 'b0');
  gradient.addColorStop(.38, color + '40');
  gradient.addColorStop(1, color + '00');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 32, 32);
  return glow;
});

function resize() {
  const bounds = stage.getBoundingClientRect();
  width = Math.max(1, bounds.width);
  height = Math.max(1, bounds.height);
  focal = Math.min(height * 1.67, width * 1.65, 1000);
  ratio = Math.min(devicePixelRatio || 1, compactRenderer.matches ? 1.45 : 1.8);
  stage.style.setProperty('--stage-circle', Math.round(height * .96) + 'px');
  for (const canvas of [modelCanvas, sparks]) {
    const pixelsX = Math.max(1, Math.round(width * ratio));
    const pixelsY = Math.max(1, Math.round(height * ratio));
    if (canvas.width !== pixelsX || canvas.height !== pixelsY) {
      canvas.width = pixelsX;
      canvas.height = pixelsY;
      rendererRevision++;
    }
  }
}
if (typeof ResizeObserver === 'function') new ResizeObserver(resize).observe(stage);
window.addEventListener('resize', resize);
resize();

function drawParticles(t, progress, open, angle, reveal, reduce) {
  particles.setTransform(ratio, 0, 0, ratio, 0, 0);
  particles.clearRect(0, 0, width, height);
  if (progress <= 0) return;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const assembling = progress < 1;
  const burst = reveal == null ? 0 : Math.sin(clamp(reveal / 3) * Math.PI);
  const fleckCount = compactRenderer.matches ? 285 : flecks.length;
  const driftCount = compactRenderer.matches ? 55 : 102;
  for (let i = 0; i < fleckCount; i++) {
    const f = flecks[i];
    let position;
    let alpha;
    if (assembling) {
      const p = clamp((progress - f.start) / (1 - f.start));
      if (p <= 0) continue;
      const approach = 1 - Math.pow(1 - p, 2.25);
      const rotation = f.angle + p * (2 + f.speed);
      position = [
        lerp(Math.cos(rotation) * f.orbit, f.target[0], approach),
        lerp(f.rise, f.target[1], approach),
        lerp(Math.sin(rotation) * f.orbit, f.target[2], approach)
      ];
      alpha = Math.sin(p * Math.PI * .91) * (i < driftCount ? .92 : .78);
      if (i >= driftCount) alpha *= 1 - ease(clamp((p - .82) / .18));
    } else {
      const drift = i < driftCount;
      if (!drift && (!burst || i > driftCount + 105)) break;
      const spin = f.angle + (reduce ? 0 : t * .11 * f.speed) + (drift ? 0 : open * 1.2);
      const radius = drift ? f.orbit * .9 + .22 : .6 + f.orbit * burst;
      position = [
        Math.cos(spin) * radius,
        drift ? f.rise * .81 + Math.sin(spin * 2 + f.offset) * .12 : f.target[1] + f.rise * burst * .45,
        Math.sin(spin) * radius
      ];
      alpha = drift ? (.20 + .44 * Math.pow(.5 + .5 * Math.sin(t * f.speed + f.offset), 2))
        : burst * .75;
    }
    const [x, y, z] = project(position, cos, sin);
    if (x < -12 || x > width + 12 || y < -12 || y > height + 12) continue;
    const radius = f.size * clamp(5.5 / z, .55, 1.7);
    particles.globalAlpha = alpha;
    particles.drawImage(glows[f.color], x - radius * 4, y - radius * 4, radius * 8, radius * 8);
    if (f.size > 1.24) {
      particles.fillStyle = moteColors[f.color];
      particles.fillRect(x - radius * .32, y - radius * .32, radius * .64, radius * .64);
    }
  }
  particles.globalAlpha = 1;
}
