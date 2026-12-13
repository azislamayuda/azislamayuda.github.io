// Run: node --test assets/js/src/
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateGalaxy, generateStars } from './galaxy-data.mjs';

const allFinite = (arrays) => arrays.every((a) => a.every(Number.isFinite));

for (const count of [5000, 15000]) {
  test(`galaxy: ${count} particles, finite, inside radius 1.2`, () => {
    const g = generateGalaxy(count);
    assert.equal(g.position.length, count * 3);
    assert.equal(g.tint.length, count * 3);
    assert.equal(g.size.length, count);
    assert.ok(allFinite([g.position, g.tint, g.size]));
    for (let i = 0; i < count; i++) {
      assert.ok(Math.hypot(g.position[i * 3], g.position[i * 3 + 1]) < 1.2);
      assert.ok(g.size[i] > 0);
    }
  });
}

test('galaxy: same seed gives the same sky', () => {
  assert.deepEqual(generateGalaxy(500).position, generateGalaxy(500).position);
});

test('stars: count, finite, clip-space bounds', () => {
  const s = generateStars(1200, 1, 2);
  assert.equal(s.position.length, 3600);
  assert.equal(s.twinkle.length, 3600);
  assert.ok(allFinite([s.position, s.tint, s.size, s.twinkle]));
  assert.ok(s.position.every((v) => v >= -1 && v <= 1));
});
