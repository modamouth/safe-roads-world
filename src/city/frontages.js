import { ROAD } from '../journey/sim.js';
import { CITY_FRONTAGES } from './streetscape.js';

const DRAW_DISTANCE = 300, NEAR = 4;
const blend = (a, b, t) => a + (b - a) * t;

// Correct for the perspective baked into the artwork so equally spaced
// strips correspond to equal world distances. Use Phaser texture frames so
// both Canvas and WebGL can draw the same frontages.
function wallFrames(texture, art, face, count) {
  const bitmap = texture.getSourceImage();
  const [w, h] = art.size;
  const [[u0, top0, bottom0], [u1, top1, bottom1]] = art[face];
  const ratio = (bottom1 - top1) / (bottom0 - top0);
  const sourceTime = t => t / blend(ratio, 1, t);
  return Array.from({ length: count }, (_, i) => {
    const key = face + '-' + i;
    if (!texture.has(key)) {
      const t = sourceTime((i + 0.5) / count);
      const x0 = Math.floor(blend(u0, u1, sourceTime(i / count)) * bitmap.width / w);
      const x1 = Math.floor(blend(u0, u1, sourceTime((i + 1) / count)) * bitmap.width / w);
      const y0 = Math.round(blend(top0, top1, t) * bitmap.height / h);
      const y1 = Math.round(blend(bottom0, bottom1, t) * bitmap.height / h);
      texture.add(key, 0, x0, y0, Math.max(1, x1 - x0), y1 - y0);
    }
    return key;
  });
}

export function createCityFrontages(scene, layer, view) {
  const walls = [];
  function addWall(art, face, from, to, count) {
    const group = scene.add.container().setVisible(false);
    layer.add(group);
    const frames = wallFrames(scene.textures.get(art.key), art, face, count);
    const points = Array.from({ length: count + 1 }, (_, i) => {
      const t = i / count;
      return { s: blend(from.s, to.s, t), x: blend(from.x, to.x, t), px: 0, k: 0 };
    });
    const strips = frames.map(frame => {
      const strip = scene.add.image(0, 0, art.key, frame).setOrigin(0, 1).setVisible(false);
      group.add(strip);
      return strip;
    });
    walls.push({ group, points, strips, from, to, sideWall: face === 'facade', height: art.height });
  }

  for (const { side, blocks } of CITY_FRONTAGES) {
    for (const [s, art, setback = 0] of blocks) {
      const x = side * (ROAD.EDGE + 3.8 + setback);
      const near = { s: s - art.length / 2, x }, far = { s: s + art.length / 2, x };
      addWall(art, 'facade', near, far, 64);
      addWall(art, 'end', { s: near.s, x: x + side * art.depth }, near, 40);
    }
  }

  let lastS, lastX;
  return (cs, camX, shape, focal, center, horizon, cameraHeight) => {
    if (cs === lastS && camX === lastX) return;
    lastS = cs;
    lastX = camX;
    for (const wall of walls) {
      const near = wall.from.s - cs, far = wall.to.s - cs;
      const visible = far >= NEAR && near <= DRAW_DISTANCE;
      wall.group.setVisible(visible);
      if (!visible) continue;
      wall.group.setDepth(-Math.max(NEAR, near) + (wall.sideWall ? 0 : 0.01));
      wall.group.setAlpha(Math.min(1, (DRAW_DISTANCE - near) / 65));
      for (const point of wall.points) {
        const z = Math.max(NEAR, point.s - cs);
        point.k = focal / z;
        point.px = center + (shape.rel(cs, z) + point.x - camX) * point.k;
      }
      wall.strips.forEach((strip, i) => {
        const a = wall.points[i], b = wall.points[i + 1];
        const left = Math.min(a.px, b.px), right = Math.max(a.px, b.px);
        const onscreen = b.s - cs >= NEAR && right > view.x && left < view.x + view.w && right - left > 0.01;
        strip.setVisible(onscreen);
        if (!onscreen) return;
        const k = (a.k + b.k) / 2;
        strip.setFlipX(a.px > b.px).setPosition(left, horizon + cameraHeight * k);
        strip.setDisplaySize(right - left + 0.35, wall.height * k);
      });
    }
  };
}
