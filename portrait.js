import { ParticleField } from './particle-physics.js';

const host = document.querySelector('.portrait');
let canvas = host.querySelector('canvas');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const coarse = matchMedia('(pointer: coarse)');
const crop = { width: 810, height: 1010 };
let field, colors, seeds, gl, ctx, program, positionBuffer, uniforms;
let width = 1, height = 1, ratio = 1, scale = 1, originX = 0, originY = 0;
let pointer = null, pointerId = null, visible = true, running = 0, lastTime = 0;
let isLost = false;
let randomState = 7319;
const random = () => {
  randomState = (Math.imul(randomState, 1664525) + 1013904223) >>> 0;
  return randomState / 4294967296;
};

function samplePhoto(photo) {
  const sampler = document.createElement('canvas');
  sampler.width = crop.width;
  sampler.height = crop.height;
  const context = sampler.getContext('2d', { willReadFrequently: true });
  context.drawImage(photo, 0, 0);
  const pixels = context.getImageData(0, 0, crop.width, crop.height).data;
  const candidates = [];
  for (let p = 0; p < pixels.length; p += 4) {
    if (pixels[p + 3] > 220) candidates.push(p / 4);
  }
  if (!candidates.length) throw new Error('Portrait contains no visible pixels');
  const count = gl ? (coarse.matches || innerWidth < 641 ? 70000 : 165000) : 16000;
  const homes = new Float32Array(count * 2);
  colors = new Float32Array(count * 3);
  seeds = new Float32Array(count);
  for (let i = 0; i < count;) {
    const pixel = candidates[Math.floor(random() * candidates.length)];
    const p = pixel * 4;
    const luma = (pixels[p] * .2126 + pixels[p + 1] * .7152 + pixels[p + 2] * .0722) / 255;
    if (random() > .45 + .55 * Math.sqrt(luma)) continue;
    const light = Math.pow(Math.max(0, Math.min(1, (luma - .035) / .72)), .72);
    homes[i * 2] = pixel % crop.width + random() - .5;
    homes[i * 2 + 1] = Math.floor(pixel / crop.width) + random() - .5;
    colors[i * 3] = .025 + .81 * Math.pow(light, 1.55);
    colors[i * 3 + 1] = .18 + .74 * light;
    colors[i * 3 + 2] = .22 + .75 * light;
    seeds[i] = random();
    i++;
  }
  field = new ParticleField(homes, seeds);
  host.dataset.points = String(count);
}

const vertex = `
attribute vec2 aPosition;
attribute vec3 aColor;
attribute float aSeed;
uniform vec2 uViewport;
uniform vec2 uOrigin;
uniform float uScale;
uniform float uRatio;
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec2 pixel = aPosition * uScale + uOrigin;
  gl_Position = vec4(pixel.x / uViewport.x * 2.0 - 1.0, 1.0 - pixel.y / uViewport.y * 2.0, 0.0, 1.0);
  gl_PointSize = (0.72 + aSeed * 0.65) * uRatio;
  vColor = aColor;
  vAlpha = 0.28 + 0.57 * aSeed;
}`;
const fragment = `
precision mediump float;
varying vec3 vColor;
varying float vAlpha;
void main() {
  float r = length(gl_PointCoord - 0.5);
  if (r > 0.5) discard;
  float soft = 1.0 - smoothstep(0.15, 0.5, r);
  gl_FragColor = vec4(vColor, vAlpha * soft);
}`;

function shader(type, source) {
  const result = gl.createShader(type);
  gl.shaderSource(result, source);
  gl.compileShader(result);
  if (!gl.getShaderParameter(result, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(result));
  return result;
}
function attribute(name, size, data, dynamic = false) {
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, data, dynamic ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
  const location = gl.getAttribLocation(program, name);
  gl.enableVertexAttribArray(location);
  gl.vertexAttribPointer(location, size, gl.FLOAT, false, 0, 0);
  return buffer;
}
function initializeGL() {
  program = gl.createProgram();
  const vs = shader(gl.VERTEX_SHADER, vertex);
  const fs = shader(gl.FRAGMENT_SHADER, fragment);
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  positionBuffer = attribute('aPosition', 2, field.positions, true);
  attribute('aColor', 3, colors);
  attribute('aSeed', 1, seeds);
  uniforms = Object.fromEntries(['Viewport', 'Origin', 'Scale', 'Ratio'].map(name => [name, gl.getUniformLocation(program, 'u' + name)]));
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
  gl.clearColor(0, 0, 0, 0);
  host.dataset.renderer = 'webgl';
}
function fallback() {
  if (gl) {
    const replacement = canvas.cloneNode();
    canvas.replaceWith(replacement);
    canvas = replacement;
  }
  gl = null;
  ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  host.dataset.renderer = 'canvas2d';
}
function resize() {
  const rect = canvas.getBoundingClientRect();
  width = rect.width;
  height = rect.height;
  ratio = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  scale = Math.min(width * .91 / crop.width, (height - 88) / crop.height);
  originX = (width - crop.width * scale) / 2;
  originY = 24;
  if (gl && !isLost) gl.viewport(0, 0, canvas.width, canvas.height);
  pointer = null;
  requestDraw();
}
function paint() {
  if (gl) {
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, field.positions);
    gl.uniform2f(uniforms.Viewport, width, height);
    gl.uniform2f(uniforms.Origin, originX, originY);
    gl.uniform1f(uniforms.Scale, scale);
    gl.uniform1f(uniforms.Ratio, ratio);
    gl.drawArrays(gl.POINTS, 0, seeds.length);
  } else {
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'lighter';
    const stride = Math.max(1, Math.ceil(seeds.length / 16000));
    for (let i = 0; i < seeds.length; i += stride) {
      ctx.fillStyle = `rgba(${Math.round(colors[i * 3] * 255)},${Math.round(colors[i * 3 + 1] * 255)},${Math.round(colors[i * 3 + 2] * 255)},${.4 + .5 * seeds[i]})`;
      ctx.fillRect(field.positions[i * 2] * scale + originX, field.positions[i * 2 + 1] * scale + originY, 1.2, 1.2);
    }
  }
  host.dataset.ready = 'true';
}
function frame(time) {
  running = 0;
  if (!field || !visible || document.hidden || isLost) return;
  const delta = lastTime ? Math.min((time - lastTime) / 1000, .05) : 1 / 60;
  lastTime = time;
  const radius = Math.min(95, Math.max(56, width * .14)) / scale;
  const moving = field.step(delta, pointer, radius, motion.matches ? .4 : 1);
  paint();
  if (moving || pointer) requestDraw();
}
function requestDraw() {
  if (!running && field && visible && !document.hidden && !isLost) running = requestAnimationFrame(frame);
}
function clearPointer() {
  pointer = null;
  pointerId = null;
  lastTime = 0;
  requestDraw();
}
function movePointer(event) {
  if (!event.isPrimary || event.target.closest('button')) return;
  const rect = canvas.getBoundingClientRect();
  pointer = { x: (event.clientX - rect.left - originX) / scale, y: (event.clientY - rect.top - originY) / scale };
  pointerId = event.pointerId;
  requestDraw();
}
host.addEventListener('pointermove', movePointer);
host.addEventListener('pointerdown', movePointer);
host.addEventListener('pointerleave', clearPointer);
host.addEventListener('pointercancel', clearPointer);
host.addEventListener('pointerup', event => {
  if (event.pointerType !== 'mouse' && event.pointerId === pointerId) clearPointer();
});
host.querySelector('button').addEventListener('pointerenter', clearPointer);
host.querySelector('button').addEventListener('click', () => {
  if (!field) return;
  clearPointer();
  field.disperse(motion.matches ? 90 : 650);
  requestDraw();
});
window.addEventListener('blur', clearPointer);
window.addEventListener('scroll', clearPointer, { passive: true });
document.addEventListener('visibilitychange', () => {
  clearPointer();
  if (!document.hidden) requestDraw();
});
motion.addEventListener('change', clearPointer);
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting;
  if (visible) {
    lastTime = 0;
    requestDraw();
  } else clearPointer();
}).observe(host);
new ResizeObserver(resize).observe(host);

async function start() {
  try {
    gl = canvas.getContext('webgl', { alpha: true, antialias: false, powerPreference: 'low-power' });
    const photo = new Image();
    photo.src = new URL('assets/portrait-source.png', import.meta.url).href;
    await photo.decode();
    samplePhoto(photo);
    try {
      if (gl) initializeGL();
      else fallback();
    } catch (error) {
      console.warn('Using the portrait canvas renderer.', error);
      fallback();
    }
    canvas.addEventListener('webglcontextlost', event => {
      event.preventDefault();
      isLost = true;
      if (running) cancelAnimationFrame(running);
      running = 0;
      delete host.dataset.ready;
    });
    canvas.addEventListener('webglcontextrestored', () => {
      isLost = false;
      try { initializeGL(); resize(); } catch { fallback(); resize(); }
    });
    if (!motion.matches) field.disperse(440);
    resize();
  } catch (error) {
    console.warn('The portrait preview is available.', error);
    host.dataset.renderer = 'image';
    canvas.hidden = true;
    host.querySelector('button').hidden = true;
    host.querySelector('.gesture').hidden = true;
  }
}
start();
