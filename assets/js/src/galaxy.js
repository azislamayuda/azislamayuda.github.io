import {
  WebGLRenderer, Scene, PerspectiveCamera, BufferGeometry, BufferAttribute, PlaneGeometry,
  Points, Mesh, Group, ShaderMaterial, AdditiveBlending,
} from 'three';
import { generateGalaxy, generateStars } from './galaxy-data.mjs';

const canvas = document.querySelector('#sky');
const hero = document.querySelector('#header');
const slot = document.querySelector('.hero-galaxy');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

const MAX_TILT = 0.35;
const SPIN = 0.035;
const INCLINE = -0.8; // disc seen at an angle, not face-on

// Probe on a throwaway canvas: three logs a console error before throwing when WebGL2 is missing.
function hasWebGL2() {
  const gl = document.createElement('canvas').getContext('webgl2');
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return !!gl;
}

if (canvas && hero && slot) {
  if (hasWebGL2()) init();
  else canvas.hidden = true;
}

const noise = /* glsl */ `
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
  }`;

// One celestial body per section, placed in CSS px from the viewport size.
// kind: 0 cratered moon, 1 banded gas giant, 2 ringed ice giant, 3 ocean world seen as a horizon.
const BODIES = {
  about: (w, h, m) => ({ kind: 2, x: w * (w < 992 ? 0.86 : 0.9), y: h * 0.24, r: m * (w < 992 ? 0.16 : 0.13), a: [0.24, 0.3, 0.48], b: [0.72, 0.78, 0.9] }),
  resume: (w, h, m) => ({ kind: 0, x: w * 0.07, y: h * 0.3, r: m * 0.08, a: [0.22, 0.23, 0.28], b: [0.7, 0.72, 0.78] }),
  services: (w, h, m) => ({ kind: 0, x: w * 0.02, y: h * 0.58, r: m * 0.2, a: [0.2, 0.21, 0.26], b: [0.66, 0.69, 0.76] }),
  portfolio: (w, h, m) => ({ kind: 1, x: w * 1.0, y: h * 0.42, r: m * 0.3, a: [0.18, 0.22, 0.38], b: [0.6, 0.66, 0.84] }),
  contact: (w, h) => ({ kind: 3, x: w * 0.5, y: h + w * 0.62, r: w * 0.78, a: [0.06, 0.1, 0.26], b: [0.5, 0.58, 0.76] }),
};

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
      ${noise}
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
    uniforms: { uDpr: { value: dpr }, uScale: { value: 1 }, uOpacity: { value: small ? 0.85 : 1 } },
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
  const galaxyGeometry = geometry(generateGalaxy(small ? 20000 : 70000));

  // Planet drawn on a screen-space quad: sphere normal from the quad position, lit from the upper left.
  const planetGeometry = new PlaneGeometry(2, 2);
  const planetMaterial = new ShaderMaterial({
    uniforms: {
      uCenter: { value: [0, 0] }, uRadius: { value: 1 }, uRes: { value: [1, 1] }, uExtent: { value: 1.2 },
      uKind: { value: 0 }, uA: { value: [0, 0, 0] }, uB: { value: [1, 1, 1] },
    },
    vertexShader: /* glsl */ `
      uniform vec2 uCenter;
      uniform float uRadius;
      uniform vec2 uRes;
      uniform float uExtent;
      varying vec2 vP;
      void main() {
        vP = position.xy * uExtent;
        vec2 px = uCenter + vec2(vP.x, -vP.y) * uRadius;
        gl_Position = vec4(px.x / uRes.x * 2.0 - 1.0, 1.0 - px.y / uRes.y * 2.0, 0.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform int uKind;
      uniform vec3 uA;
      uniform vec3 uB;
      varying vec2 vP;
      ${noise}
      void main() {
        vec3 light = normalize(vec3(-0.65, 0.5, 0.55));
        float r2 = dot(vP, vP);
        vec4 color = vec4(0.0);
        // ring: tilted ellipse, its far half hides behind the planet
        float ringA = 0.0;
        vec3 ringC = vec3(0.0);
        if (uKind == 2) {
          vec2 q = mat2(0.94, 0.34, -0.34, 0.94) * vP;
          q.y /= 0.24;
          float rr = length(q);
          ringA = smoothstep(1.35, 1.42, rr) * (1.0 - smoothstep(2.05, 2.2, rr)) * (0.45 + 0.4 * noise(vec2(rr * 38.0, 0.0)));
          ringC = mix(uA, uB, 0.8) * (q.x < 0.0 ? 1.0 : 0.55);
          if (q.y > 0.0 && r2 < 1.0) ringA = 0.0;
        }
        if (r2 < 1.0) {
          vec3 n = vec3(vP, sqrt(1.0 - r2));
          float lit = max(dot(n, light), 0.0);
          vec2 s = vec2(atan(n.x, n.z), n.y);
          float t;
          if (uKind == 0) t = fbm(n.xy * 4.0) * 0.8 + smoothstep(0.62, 0.7, noise(n.xy * 7.0 + 3.0)) * 0.25;
          else if (uKind == 3) t = smoothstep(0.5, 0.56, fbm(n.xy * 2.6 + 5.0)) * 0.55 + smoothstep(0.55, 0.8, fbm(n.xy * 5.0 - 2.0)) * 0.45;
          else t = 0.5 + 0.5 * sin(s.y * (uKind == 1 ? 16.0 : 8.0) + fbm(vec2(s.x * 1.5, s.y * 5.0)) * 3.0);
          vec3 surface = mix(uA, uB, t) * (0.04 + 0.96 * lit);
          float rim = pow(1.0 - n.z, 3.0) * smoothstep(-0.2, 0.6, dot(n, light));
          color = vec4(surface + vec3(0.45, 0.55, 0.85) * rim * 0.6, 1.0);
        } else {
          // thin atmosphere halo on the lit limb
          float d = sqrt(r2) - 1.0;
          float halo = exp(-d * 28.0) * smoothstep(-0.3, 0.7, dot(normalize(vP), light.xy));
          color = vec4(vec3(0.45, 0.55, 0.85), halo * 0.5);
        }
        color.rgb = mix(color.rgb, ringC, ringA);
        color.a = max(color.a, ringA);
        gl_FragColor = color;
      }`,
    transparent: true, depthTest: false, depthWrite: false,
  });
  const planet = new Mesh(planetGeometry, planetMaterial);
  planet.frustumCulled = false;
  planet.visible = false;

  const disc = new Points(galaxyGeometry, galaxyMaterial);
  const tilt = new Group();
  const place = new Group();
  tilt.add(disc);
  place.add(tilt);
  const scene = new Scene();
  scene.add(new Mesh(fogGeometry, fogMaterial), new Points(faint, starMaterial), new Points(bright, starMaterial), planet, place);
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
        // the galaxy fills the screen: more particles carry the size, dots stay star-sized
        galaxyMaterial.uniforms.uScale.value = Math.min(box.width / 480, 1.3);
        tilt.rotation.set(INCLINE + state.tiltX, state.tiltY, 0.4);
        disc.rotation.z = state.spin;
      }
      const body = !place.visible && BODIES[document.querySelector('section.section-show')?.id]?.(innerWidth, innerHeight, Math.min(innerWidth, innerHeight));
      planet.visible = !!body;
      if (body) {
        const u = planetMaterial.uniforms;
        u.uCenter.value = [body.x, body.y];
        u.uRadius.value = body.r;
        u.uRes.value = [innerWidth, innerHeight];
        u.uExtent.value = body.kind === 2 ? 2.3 : 1.15;
        u.uKind.value = body.kind;
        u.uA.value = body.a;
        u.uB.value = body.b;
      }
      time.value = state.time;
      renderer.render(scene, camera);
    },
    dispose() {
      for (const o of [faint, bright, fogGeometry, galaxyGeometry, planetGeometry, starMaterial, fogMaterial, galaxyMaterial, planetMaterial, renderer]) o.dispose();
    },
  };
}

function init() {
  const state = { time: 0, spin: 0, tiltX: 0, tiltY: 0, shiftX: 0, shiftY: 0 };
  const target = { tiltX: 0, tiltY: 0, shiftX: 0, shiftY: 0 };
  let three = null;
  let frame = 0;
  let last = 0;
  let heroShown = true;

  const running = () => heroShown && !reduceMotion.matches && !document.hidden;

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

  new IntersectionObserver(([entry]) => {
    heroShown = entry.isIntersecting;
    update();
  }).observe(slot);
  // main.js swaps .section-show when the nav changes page; redraw only when the shown page changes
  let page = null;
  const pageObserver = new MutationObserver(() => {
    const shown = document.querySelector('section.section-show')?.id ?? null;
    if (shown !== page) {
      page = shown;
      update();
    }
  });
  for (const section of document.querySelectorAll('section')) pageObserver.observe(section, { attributeFilter: ['class'] });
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
