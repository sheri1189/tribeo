import * as ImageManipulator from 'expo-image-manipulator';
import { PHOTO_MAX_PX } from './constants';

export type PickedImage = { uri: string; width: number; height: number };

/** Resize so the longest edge is <= 1600px and re-encode as JPEG (Section 8.6-M). */
export async function compressImage(uri: string, width?: number, height?: number): Promise<PickedImage> {
  const landscape = (width ?? 0) >= (height ?? 0);
  const needsResize = Math.max(width ?? PHOTO_MAX_PX + 1, height ?? 0) > PHOTO_MAX_PX;
  const actions = needsResize ? [{ resize: landscape ? { width: PHOTO_MAX_PX } : { height: PHOTO_MAX_PX } }] : [];
  const out = await ImageManipulator.manipulateAsync(uri, actions, { compress: 0.8, format: ImageManipulator.SaveFormat.JPEG });
  return { uri: out.uri, width: out.width, height: out.height };
}

export function targetSize(width: number, height: number, max = PHOTO_MAX_PX): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}
