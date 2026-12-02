import { loadImage } from './imageLoader.ts';

const IMAGE_DATA_URL = /^data:image\/[a-z0-9.+-]+(?:;[^,]*)?;base64,([A-Za-z0-9+/]+={0,2})$/i;

const isImageDataUrl = (value: string): boolean => {
  const match = IMAGE_DATA_URL.exec(value);
  return match !== null && match[1].length % 4 === 0;
};

export const MAX_UPLOAD_FILE_BYTES = 20 * 1024 * 1024;
export const MAX_TOTAL_UPLOAD_BYTES = 60 * 1024 * 1024;

export type UploadValidationError = 'count' | 'type' | 'size' | 'total';

export const validateUploadFiles = (files: File[], required: number): UploadValidationError | null => {
  if (files.length !== required) return 'count';
  if (files.some((file) => !file.type.startsWith('image/'))) return 'type';
  if (files.some((file) => file.size > MAX_UPLOAD_FILE_BYTES)) return 'size';
  if (files.reduce((sum, file) => sum + file.size, 0) > MAX_TOTAL_UPLOAD_BYTES) return 'total';
  return null;
};

export const buildUploadedShots = (dataUrls: string[], required: number): string[] | null =>
  dataUrls.length === required && dataUrls.every(isImageDataUrl) ? [...dataUrls] : null;

export const decodeUploadedShots = async (dataUrls: string[]): Promise<boolean> => {
  try {
    await Promise.all(dataUrls.map(loadImage));
    return true;
  } catch {
    return false;
  }
};
