import test from 'node:test';
import assert from 'node:assert/strict';
import { imageMotionRect, motionForShot } from '../src/image-motion.js';

const motions = ['zoom-in', 'zoom-out', 'pan-left', 'pan-right', 'drift-up', 'drift-down'];
const sizes = [
  [1920, 1080, 1280, 720], // landscape to landscape
  [1920, 1080, 720, 1280], // landscape to portrait
  [1080, 1920, 1280, 720], // portrait to landscape
  [1080, 1920, 720, 1280], // portrait to portrait
  [1000, 1000, 720, 1280], // square to portrait
  [4000, 250, 360, 640], // extreme wide crop
  [250, 4000, 640, 360], // extreme tall crop
  [24, 16, 1920, 1080], // small source upscaled
];
const epsilon = 1e-8;
const close = (actual, expected) => assert.ok(
  Math.abs(actual - expected) <= epsilon * Math.max(1, Math.abs(expected)),
  `${actual} should be approximately ${expected}`,
);
const rectAt = (size, progress, index) => imageMotionRect(...size, progress, index);

function assertCover(rect, canvasWidth, canvasHeight) {
  assert.ok(Object.values(rect).every(Number.isFinite));
  assert.ok(rect.width >= canvasWidth - epsilon);
  assert.ok(rect.height >= canvasHeight - epsilon);
  assert.ok(rect.x <= epsilon, 'left edge must cover the canvas');
  assert.ok(rect.y <= epsilon, 'top edge must cover the canvas');
  assert.ok(rect.x + rect.width >= canvasWidth - epsilon, 'right edge must cover the canvas');
  assert.ok(rect.y + rect.height >= canvasHeight - epsilon, 'bottom edge must cover the canvas');
}

test('motion names alternate in the specified order and repeat every six shots', () => {
  for (let index = 0; index < 24; index++) {
    assert.equal(motionForShot(index), motions[index % motions.length]);
  }
  assert.equal(motionForShot(-1), 'drift-down');
  assert.equal(motionForShot(-6), 'zoom-in');
  assert.equal(motionForShot(2.9), 'pan-left');
  for (const index of [undefined, NaN, Infinity, -Infinity]) {
    assert.equal(motionForShot(index), 'zoom-in');
  }
});

test('every motion covers landscape, portrait and extreme aspect ratios at start, middle and end', () => {
  for (const size of sizes) {
    for (let index = 0; index < motions.length; index++) {
      for (const progress of [0, 0.5, 1]) {
        const rect = rectAt(size, progress, index);
        assert.deepEqual(Object.keys(rect), ['x', 'y', 'width', 'height']);
        assertCover(rect, size[2], size[3]);
        close(rect.width / rect.height, size[0] / size[1]);
      }
    }
  }
});

test('dense progress samples never expose an empty edge and each motion stays monotone', () => {
  for (const size of sizes) {
    for (let index = 0; index < motions.length; index++) {
      const start = rectAt(size, 0, index);
      const end = rectAt(size, 1, index);
      let previous = start;
      for (let step = 1; step <= 100; step++) {
        const rect = rectAt(size, step / 100, index);
        assertCover(rect, size[2], size[3]);
        for (const key of ['x', 'y', 'width', 'height']) {
          if (end[key] > start[key]) assert.ok(rect[key] >= previous[key] - epsilon);
          else if (end[key] < start[key]) assert.ok(rect[key] <= previous[key] + epsilon);
          else close(rect[key], previous[key]);
        }
        previous = rect;
      }
      assert.notDeepEqual(start, end, `${motions[index]} must animate every source shape`);
    }
  }
});

test('zoom-in grows from 1.05 to 1.14 times cover while zoom-out does the reverse', () => {
  for (const size of sizes) {
    const coverScale = Math.max(size[2] / size[0], size[3] / size[1]);
    for (const [index, zooms] of [[0, [1.05, 1.095, 1.14]], [1, [1.14, 1.095, 1.05]]]) {
      for (const [step, progress] of [0, 0.5, 1].entries()) {
        const rect = rectAt(size, progress, index);
        close(rect.width, size[0] * coverScale * zooms[step]);
        close(rect.height, size[1] * coverScale * zooms[step]);
        close(rect.x, (size[2] - rect.width) / 2);
        close(rect.y, (size[3] - rect.height) / 2);
      }
    }
    const start = rectAt(size, 0, 1);
    const end = rectAt(size, 1, 1);
    assert.ok(start.width > end.width);
    assert.ok(start.height > end.height);
    assert.ok(start.x < end.x);
    assert.ok(start.y < end.y);
    assert.deepEqual(start, rectAt(size, 1, 0));
    assert.deepEqual(end, rectAt(size, 0, 0));
  }
});

test('pans move only their named axis, keep constant zoom and stay within a small travel budget', () => {
  for (const size of sizes) {
    const coverScale = Math.max(size[2] / size[0], size[3] / size[1]);
    for (const [index, axis, direction] of [[2, 'x', -1], [3, 'x', 1], [4, 'y', -1], [5, 'y', 1]]) {
      const start = rectAt(size, 0, index);
      const middle = rectAt(size, 0.5, index);
      const end = rectAt(size, 1, index);
      const otherAxis = axis === 'x' ? 'y' : 'x';
      const canvasLength = axis === 'x' ? size[2] : size[3];
      const imageLength = axis === 'x' ? start.width : start.height;
      close(start.width, size[0] * coverScale * 1.1);
      close(start.height, size[1] * coverScale * 1.1);
      assert.equal(start.width, end.width);
      assert.equal(start.height, end.height);
      assert.equal(start[otherAxis], end[otherAxis]);
      assert.ok((end[axis] - start[axis]) * direction > 0);
      close(middle.x, (size[2] - middle.width) / 2);
      close(middle.y, (size[3] - middle.height) / 2);
      assert.ok(Math.abs(end[axis] - start[axis]) <= canvasLength * 0.06 + epsilon);
      assert.ok(Math.abs(end[axis] - start[axis]) <= (imageLength - canvasLength) * 0.35 + epsilon);
    }
  }
});

test('all moving coordinates interpolate with smoothstep instead of linear progress', () => {
  const size = sizes[1];
  for (let index = 0; index < motions.length; index++) {
    const start = rectAt(size, 0, index);
    const end = rectAt(size, 1, index);
    for (const progress of [0.1, 0.25, 0.75, 0.9]) {
      const eased = progress * progress * (3 - 2 * progress);
      const rect = rectAt(size, progress, index);
      for (const key of ['x', 'y', 'width', 'height']) {
        close(rect[key], start[key] + (end[key] - start[key]) * eased);
      }
    }
    const key = index < 2 ? 'width' : index < 4 ? 'x' : 'y';
    const totalTravel = Math.abs(end[key] - start[key]);
    const edgeTravel = Math.abs(rectAt(size, 0.01, index)[key] - start[key]);
    const middleTravel = Math.abs(rectAt(size, 0.51, index)[key] - rectAt(size, 0.5, index)[key]);
    assert.ok(edgeTravel < totalTravel * 0.001, 'smooth start has near-zero velocity');
    assert.ok(edgeTravel < middleTravel);
    close(Math.abs(end[key] - rectAt(size, 0.99, index)[key]), edgeTravel);
  }
});

test('progress clamps at both ends and invalid progress defaults to the beginning', () => {
  for (let index = 0; index < motions.length; index++) {
    const size = sizes[2];
    const start = rectAt(size, 0, index);
    const end = rectAt(size, 1, index);
    for (const progress of [-Infinity, -10, -0.01, NaN, undefined, null, '0.5']) {
      assert.deepEqual(rectAt(size, progress, index), start);
    }
    for (const progress of [1.01, 10, Infinity]) {
      assert.deepEqual(rectAt(size, progress, index), end);
    }
  }
});

test('calls are deterministic and return independent plain rectangles', () => {
  const first = rectAt(sizes[0], 0.37, 3);
  const second = rectAt(sizes[0], 0.37, 3);
  assert.deepEqual(first, second);
  assert.notEqual(first, second);
  first.x = 9999;
  assert.deepEqual(rectAt(sizes[0], 0.37, 3), second);
  assert.deepEqual(rectAt(sizes[0], 0.37, 9), second);
  assert.deepEqual(imageMotionRect(...sizes[0]), rectAt(sizes[0], 0, 0));
});

test('non-positive or non-finite dimensions fail explicitly rather than yield an unsafe rectangle', () => {
  for (let position = 0; position < 4; position++) {
    for (const invalid of [0, -1, NaN, Infinity, -Infinity, undefined, '1920']) {
      const dimensions = [...sizes[0]];
      dimensions[position] = invalid;
      assert.throws(() => imageMotionRect(...dimensions, 0.5, 0), RangeError);
    }
  }
});
