import {
  WebGLRenderer, Scene, PerspectiveCamera, BufferGeometry, BufferAttribute, PlaneGeometry,
  Points, Mesh, Group, ShaderMaterial, AdditiveBlending,
} from 'three';
import { generateGalaxy, generateStars } from './galaxy-data.mjs';

const canvas = document.querySelector('#sky');
const hero = document.querySelector('#header');
const slot = document.querySelector('.hero-galaxy');
const toggle = document.querySelector('.sky-toggle');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

const MAX_TILT = 0.35;
const SPIN = 0.02;
const INCLINE = -0.8; // disc seen at an angle, not face-on

// Probe on a throwaway canvas: three logs a console error before throwing when WebGL2 is missing.
function hasWebGL2() {
  const gl = document.createElement('canvas').getContext('webgl2');
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return !!gl;
}

if (canvas && hero && slot && toggle) {
  if (hasWebGL2()) init();
  else canvas.hidden = true;
}

const softDot = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5));
    gl_FragColor = vec4(vColor, a * vAlpha);
  }`;

function geometry(data) {
  const g = new BufferGeometry();
  for (const [name, array] of Object.entries(data)) g.setAttribute(name, new BufferAttribute(array, name === 'size' ? 1 : 3));
  return g;
}

function build() {
  const small = innerWidth < 992;
  const renderer = new WebGLRenderer({ canvas, antialias: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.setClearColor(0x05060d, 1);
  const dpr = renderer.getPixelRatio();
  const time = { value: 0 };

  const starMaterial = new ShaderMaterial({
    uniforms: { uTime: time, uDpr: { value: dpr } },
    vertexShader: /* glsl */ `
      attribute float size;
      attribute vec3 tint;
      attribute vec3 twinkle;
      uniform float uTime;
      uniform float uDpr;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vColor = tint;
        vAlpha = twinkle.x * (0.72 + 0.28 * sin(uTime * twinkle.z + twinkle.y));
        gl_Position = vec4(position.xy, 0.0, 1.0);
        gl_PointSize = size * uDpr;
      }`,
    fragmentShader: softDot,
    transparent: true, depthTest: false, depthWrite: false, blending: AdditiveBlending,
  });
  const starCount = small ? 600 : 1500;
  const faint = geometry(generateStars(Math.round(starCount * 0.8), 1, 1.8, 11));
  const bright = geometry(generateStars(Math.round(starCount * 0.2), 2, 3.4, 23));

  // Milky Way band across the sky: value-noise fbm masked by distance to a tilted line.
  const fogGeometry = new PlaneGeometry(2, 2);
  const fogMaterial = new ShaderMaterial({
    uniforms: { uAspect: { value: 1 } },
    vertexShader: /* glsl */ `
      varying vec2 vPos;
      void main() { vPos = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uAspect;
      varying vec2 vPos;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
      }
      float fbm(vec2 p) {
        float v = 0.0, a = 0.5;
        for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; }
        return v;
      }
      void main() {
        vec2 p = vec2(vPos.x * uAspect, vPos.y);
        float d = dot(p, normalize(vec2(0.42, 1.0))) - 0.1;
        float band = exp(-d * d / 0.09);
        float glow = smoothstep(0.35, 0.85, fbm(p * 2.2 + 3.0));
        float dust = smoothstep(0.5, 0.75, fbm(p * 4.0 - 7.0)) * exp(-d * d / 0.01);
        gl_FragColor = vec4(vec3(0.42, 0.5, 0.75), band * glow * (1.0 - 0.8 * dust) * 0.22);
      }`,
    transparent: true, depthTest: false, depthWrite: false,
  });

  const galaxyMaterial = new ShaderMaterial({
    uniforms: { uDpr: { value: dpr }, uScale: { value: 1 }, uOpacity: { value: small ? 0.5 : 1 } },
    vertexShader: /* glsl */ `
      attribute float size;
      attribute vec3 tint;
      uniform float uDpr;
      uniform float uScale;
      uniform float uOpacity;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vColor = tint;
        vAlpha = 0.6 * uOpacity;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = size * uDpr * uScale;
      }`,
    fragmentShader: softDot,
    transparent: true, depthTest: false, depthWrite: false, blending: AdditiveBlending,
  });
  const galaxyGeometry = geometry(generateGalaxy(small ? 5000 : 15000));

  const disc = new Points(galaxyGeometry, galaxyMaterial);
  const tilt = new Group();
  const place = new Group();
  tilt.add(disc);
  place.add(tilt);
  const scene = new Scene();
  scene.add(new Mesh(fogGeometry, fogMaterial), new Points(faint, starMaterial), new Points(bright, starMaterial), place);
  const camera = new PerspectiveCamera(45, 1, 0.1, 50);
  camera.position.z = 6;

  return {
    fit() {
      renderer.setSize(innerWidth, innerHeight, false);
      camera.aspect = innerWidth / innerHeight;
      camera.updateProjectionMatrix();
      fogMaterial.uniforms.uAspect.value = camera.aspect;
    },
    draw(state) {
      const box = slot.getBoundingClientRect();
      place.visible = box.width > 0;
      if (place.visible) {
        // world units per CSS pixel on the z = 0 plane
        const unit = (2 * camera.position.z * Math.tan(Math.PI / 8)) / innerHeight;
        place.position.set(
          (box.left + box.width / 2 + state.shiftX - innerWidth / 2) * unit,
          -(box.top + box.height / 2 + state.shiftY - innerHeight / 2) * unit,
          0,
        );
        place.scale.setScalar((box.width / 2) * unit);
        galaxyMaterial.uniforms.uScale.value = box.width / 480;
        tilt.rotation.set(INCLINE + state.tiltX, state.tiltY, 0.4);
        disc.rotation.z = state.spin;
      }
      time.value = state.time;
      renderer.render(scene, camera);
    },
    dispose() {
      for (const o of [faint, bright, fogGeometry, galaxyGeometry, starMaterial, fogMaterial, galaxyMaterial, renderer]) o.dispose();
    },
  };
}

function init() {
  const state = { time: 0, spin: 0, tiltX: 0, tiltY: 0, shiftX: 0, shiftY: 0 };
  const target = { tiltX: 0, tiltY: 0, shiftX: 0, shiftY: 0 };
  let three = null;
  let frame = 0;
  let last = 0;
  let paused = false;
  let heroShown = true;

  const running = () => heroShown && !paused && !reduceMotion.matches && !document.hidden;

  function tick(now) {
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    state.time += dt;
    state.spin -= SPIN * dt;
    // frame-rate independent damping: same feel at 60 Hz and 120 Hz
    const k = 1 - Math.exp(-6 * dt);
    for (const key in target) state[key] += (target[key] - state[key]) * k;
    three.draw(state);
    frame = requestAnimationFrame(tick);
  }

  function update() {
    toggle.hidden = reduceMotion.matches;
    if (document.hidden) {
      cancelAnimationFrame(frame);
      frame = 0;
      return;
    }
    three ??= build();
    three.fit();
    if (running()) {
      if (!frame) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
      }
    } else {
      cancelAnimationFrame(frame);
      frame = 0;
      three.draw(state); // setSize clears the canvas, so always leave one frame
    }
  }

  hero.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || !running()) return;
    const box = hero.getBoundingClientRect();
    const dx = e.clientX - (box.left + box.width / 2);
    const dy = e.clientY - (box.top + box.height / 2);
    target.tiltY = Math.max(-1, Math.min(1, dx / (box.width / 2))) * MAX_TILT;
    target.tiltX = Math.max(-1, Math.min(1, dy / (box.height / 2))) * MAX_TILT;
    target.shiftX = dx * 0.05;
    target.shiftY = dy * 0.05;
  });
  hero.addEventListener('pointerleave', () => {
    for (const key in target) target[key] = 0;
  });

  toggle.addEventListener('click', () => {
    paused = !paused;
    toggle.setAttribute('aria-label', paused ? 'Play animation' : 'Pause animation');
    toggle.querySelector('use').setAttribute('href', paused ? '#play' : '#pause');
    update();
  });

  new IntersectionObserver(([entry]) => {
    heroShown = entry.isIntersecting;
    update();
  }).observe(slot);
  document.addEventListener('visibilitychange', update);
  reduceMotion.addEventListener('change', update);
  addEventListener('resize', update);
  addEventListener('pagehide', () => {
    cancelAnimationFrame(frame);
    frame = 0;
    three?.dispose();
    three = null;
  });
  addEventListener('pageshow', (e) => e.persisted && update());
}
