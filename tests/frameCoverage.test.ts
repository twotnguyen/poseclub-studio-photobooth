import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CUSTOM_FRAMES } from '../src/components/Photobooth/FrameThemes.ts';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// [style]: slots per frame / frames per style
const frameShapeByStyle: Record<number, { slots: number; frames: number }> = {
  1: { slots: 1, frames: 23 },
  2: { slots: 2, frames: 9 },
  3: { slots: 4, frames: 10 },
  4: { slots: 6, frames: 15 },
  5: { slots: 8, frames: 10 },
  6: { slots: 9, frames: 5 },
};

test('every registered frame points at a PNG that exists on disk', () => {
  assert.equal(CUSTOM_FRAMES.length, 72);
  const missing: string[] = [];
  for (const frame of CUSTOM_FRAMES) {
    assert.ok(frame.imagePath, `${frame.id} declares an imagePath`);
    const diskPath = path.join(repoRoot, 'public', frame.imagePath!.replace(/^\/+/, ''));
    if (!existsSync(diskPath)) missing.push(`${frame.id}: ${frame.imagePath} -> ${diskPath}`);
  }
  assert.deepEqual(missing, [], `missing frame overlays:\n${missing.join('\n')}`);
});

test('each style has its expected number of slots and frames', () => {
  const framesByStyle: Record<number, number> = {};
  for (const frame of CUSTOM_FRAMES) {
    const shape = frameShapeByStyle[frame.style];
    assert.ok(shape, `${frame.id} belongs to a known style (${frame.style})`);
    assert.ok(frame.slots, `${frame.id} has photo slots`);
    assert.equal(frame.slots!.length, shape.slots, `${frame.id} (style ${frame.style}) slot count`);
    framesByStyle[frame.style] = (framesByStyle[frame.style] ?? 0) + 1;
  }
  assert.deepEqual(Object.keys(framesByStyle).sort(), ['1', '2', '3', '4', '5', '6']);
  assert.deepEqual(framesByStyle, Object.fromEntries(
    Object.entries(frameShapeByStyle).map(([style, shape]) => [style, shape.frames]),
  ));
});
test('registered slot rectangles match the alpha-detected slot manifest', () => {
  const manifestPath = path.join(repoRoot, '.claude/skills/photobooth-frames/slots.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as Record<string, {
    size: number[];
    slots: { box: number[] }[];
  }>;

  for (const frame of CUSTOM_FRAMES) {
    const key = frame.imagePath!.replace('/exported-frames/', '');
    const detected = manifest[key];
    assert.ok(detected, `${frame.id} has a manifest entry`);
    assert.deepEqual([frame.imageWidth, frame.imageHeight], detected.size, `${frame.id} pixel size`);
    assert.deepEqual(
      (frame.slots ?? []).map(({ x, y, w, h }) => [x, y, x + w, y + h]),
      detected.slots.map(({ box }) => box),
      `${frame.id} slot boxes`
    );
  }
  assert.equal(Object.keys(manifest).length, CUSTOM_FRAMES.length, 'manifest has no orphan frames');
});
