// Pure particle generators for the night sky. No DOM or three.js, so node can test them.

const CORE = [1, 0.851, 0.659]; // #ffd9a8
const PALE = [0.91, 0.925, 0.957]; // #e8ecf4
const BLUE = [0.624, 0.722, 1]; // #9fb8ff
const TAU = Math.PI * 2;
const ARM_START = 0.1;
const PITCH = 0.25; // tan of the arm pitch angle: about 1.4 turns from core to rim

// mulberry32: small seeded PRNG so every visit draws the same sky
export function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gauss(rand) {
  return Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(TAU * rand());
}

const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const smooth = (a, b, x) => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};

// Disc of radius ~1 in the XY plane: dense bulge plus two logarithmic arms,
// with a dark dust lane on the inner edge of arm 0.
export function generateGalaxy(count, seed = 7) {
  const rand = random(seed);
  const position = new Float32Array(count * 3);
  const tint = new Float32Array(count * 3);
  const size = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    let x, y, z, r;
    let dim = 1;
    if (rand() < 0.22) {
      r = Math.min(Math.abs(gauss(rand)) * 0.11, 0.4);
      const a = TAU * rand();
      const cos = rand() * 2 - 1;
      const sin = Math.sqrt(1 - cos * cos);
      x = r * sin * Math.cos(a);
      y = r * sin * Math.sin(a);
      z = r * cos * 0.55;
      size[i] = 1.2 + rand() * 1.8;
    } else {
      const arm = rand() < 0.5 ? 0 : 1;
      r = Math.min(ARM_START + -Math.log(1 - rand() * 0.97) * 0.28, 1.05);
      const theta = Math.log(r / ARM_START) / PITCH + arm * Math.PI + gauss(rand) * 0.09;
      const across = gauss(rand) * 0.035 * (0.6 + r);
      if (arm === 0 && r > 0.2 && across > -0.032 && across < -0.008) dim = 0.1;
      x = (r + across) * Math.cos(theta);
      y = (r + across) * Math.sin(theta);
      z = gauss(rand) * 0.018 * (1.2 - r);
      size[i] = (0.6 + rand() ** 3 * 2.4) * (dim < 1 ? 0.8 : 1);
    }
    const color = mix(mix(CORE, PALE, smooth(0.04, 0.4, r)), BLUE, smooth(0.35, 1, r) * 0.7);
    const light = (0.55 + rand() * 0.45) * dim;
    position.set([x, y, z], i * 3);
    tint.set(color.map((c) => c * light), i * 3);
  }
  return { position, tint, size };
}

// Background stars in clip space (x, y in -1..1). twinkle = brightness, phase, speed.
export function generateStars(count, minSize, maxSize, seed = 11) {
  const rand = random(seed);
  const position = new Float32Array(count * 3);
  const tint = new Float32Array(count * 3);
  const size = new Float32Array(count);
  const twinkle = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    position.set([rand() * 2 - 1, rand() * 2 - 1, 0], i * 3);
    tint.set(mix(BLUE, PALE, rand()), i * 3);
    size[i] = minSize + rand() * (maxSize - minSize);
    twinkle.set([0.35 + rand() ** 2 * 0.65, TAU * rand(), 0.6 + rand() * 1.4], i * 3);
  }
  return { position, tint, size, twinkle };
}
