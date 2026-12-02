import test from 'node:test';
import assert from 'node:assert/strict';
import { buildUploadedShots, decodeUploadedShots, validateUploadFiles, MAX_UPLOAD_FILE_BYTES } from '../src/components/Photobooth/upload.ts';

const PNG = 'data:image/png;base64,QUJD';
const JPEG = 'data:image/jpeg;base64,QUJD';

test('keeps uploaded photos in the order the user selected them', () => {
  assert.deepEqual(buildUploadedShots([PNG, JPEG, PNG], 3), [PNG, JPEG, PNG]);
});

test('returns a copy so caller mutations cannot change the upload buffer', () => {
  const input = [PNG, JPEG, PNG];
  const result = buildUploadedShots(input, 3);

  assert.ok(result);
  assert.notEqual(result, input);
  input[0] = JPEG;
  assert.equal(result[0], PNG);
});

test('rejects too few or too many photos instead of duplicating the first one', () => {
  assert.equal(buildUploadedShots([PNG], 3), null);
  assert.equal(buildUploadedShots([PNG, JPEG, PNG, JPEG], 3), null);
});

test('rejects empty, corrupt, and non-image data URLs', () => {
  assert.equal(buildUploadedShots([''], 1), null);
  assert.equal(buildUploadedShots(['first'], 1), null);
  assert.equal(buildUploadedShots(['data:image/png;base64,'], 1), null);
  assert.equal(buildUploadedShots(['data:image/png;base64,A'], 1), null);
  assert.equal(buildUploadedShots(['data:image/png;base64,AB=C'], 1), null);
  assert.equal(buildUploadedShots(['data:image/png;base64,!!!'], 1), null);
  assert.equal(buildUploadedShots(['data:text/plain;base64,QUJD'], 1), null);
  assert.equal(buildUploadedShots([PNG, 'data:image/png;base64,', PNG], 3), null);
});

const fakeFile = (size: number, type = 'image/png') => ({ size, type }) as File;

test('accepts the exact photo count within the file and batch size limits', () => {
  assert.equal(validateUploadFiles([fakeFile(1024), fakeFile(2048), fakeFile(4096)], 3), null);
});

test('rejects a batch with the wrong number of photos', () => {
  assert.equal(validateUploadFiles([fakeFile(1024)], 3), 'count');
  assert.equal(validateUploadFiles([fakeFile(1024), fakeFile(1024), fakeFile(1024), fakeFile(1024)], 3), 'count');
});

test('rejects a non-image file', () => {
  assert.equal(validateUploadFiles([fakeFile(1024, 'text/plain')], 1), 'type');
});

test('rejects a single file over the per-file limit', () => {
  assert.equal(validateUploadFiles([fakeFile(MAX_UPLOAD_FILE_BYTES + 1)], 1), 'size');
});

test('rejects a batch over the total limit even when each file is under its own limit', () => {
  const files = Array.from({ length: 6 }, () => fakeFile(11 * 1024 * 1024));
  assert.equal(validateUploadFiles(files, 6), 'total');
  assert.ok(files.every((file) => file.size <= MAX_UPLOAD_FILE_BYTES));
});

class DecodingImage {
  crossOrigin = '';
  onload: (() => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;

  set src(value: string) {
    queueMicrotask(() => {
      if (value === 'BROKEN') this.onerror?.(new Error('decode failed'));
      else this.onload?.();
    });
  }
}

test('decodeUploadedShots rejects data URLs the browser cannot decode', async () => {
  const original = globalThis.Image;
  globalThis.Image = DecodingImage as unknown as typeof Image;
  try {
    assert.equal(await decodeUploadedShots([PNG]), true);
    assert.equal(await decodeUploadedShots(['BROKEN']), false);
  } finally {
    globalThis.Image = original;
  }
});
