import assert from 'node:assert/strict';
import { SUKI_RED } from '../src/suki-watermark.js';

const expectedRed = [0xE6, 0x39, 0x46];

export function assertRedWithinTolerance(actual, location, tolerance) {
  const maximumDifference = Math.max(...actual.map((channel, index) => Math.abs(channel - expectedRed[index])));
  assert.ok(
    maximumDifference <= tolerance,
    `${location}: rouge décodé ${actual.map((value) => value.toString(16).padStart(2, '0')).join('')}, attendu ${SUKI_RED} ±${tolerance} (écart ${maximumDifference}).`,
  );
}
