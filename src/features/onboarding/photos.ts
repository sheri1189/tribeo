import { useQuery } from '@tanstack/react-query';
import { compressImage } from '@/lib/media';
import { removeFiles, signedUrl, uploadImage, type Bucket } from '@/lib/storage';
import { MAX_PHOTOS, THUMB_MAX_PX } from '@/lib/constants';
import { supabase } from '@/lib/supabase';
import { call, errorText, type CallResult, type Photo } from './api';

export type Asset = { uri: string; width?: number; height?: number; mimeType?: string | null; fileSize?: number | null };

export function useSignedUrl(bucket: Bucket, path: string | undefined) {
  return useQuery({
    queryKey: ['signed-url', bucket, path],
    queryFn: () => signedUrl(bucket, path as string),
    enabled: !!path,
    staleTime: 50 * 60_000,
  }).data ?? null;
}

const failed = (): CallResult<never> => ({ ok: false, code: 'upload', message: errorText('upload') });

/** Compress, upload the photo and its thumbnail, then register them. Nothing is left behind if that fails. */
export async function addPhoto(userId: string, asset: Asset, progress: (p: number) => void): Promise<CallResult<string>> {
  const paths: string[] = [];
  try {
    progress(0.1);
    const full = await compressImage(asset.uri, asset.width, asset.height);
    const thumb = await compressImage(full.uri, full.width, full.height, THUMB_MAX_PX);
    progress(0.3);
    paths.push(await uploadImage('photos', userId, full.uri));
    progress(0.7);
    paths.push(await uploadImage('photos', userId, thumb.uri));
    progress(0.9);
    const r = await call<string>('add_photo', { p_path: paths[0], p_thumb_path: paths[1] });
    if (!r.ok) await removeFiles('photos', paths);
    return r;
  } catch {
    await removeFiles('photos', paths).catch(() => undefined);
    return failed();
  }
}

export async function deletePhoto(id: string): Promise<CallResult> {
  const r = await call<string[]>('delete_photo', { p_id: id });
  if (r.ok) await removeFiles('photos', r.data);
  return r;
}

export function moved<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list];
  const [item] = next.splice(from, 1);
  if (item !== undefined) next.splice(Math.max(0, Math.min(list.length - 1, to)), 0, item);
  return next;
}

export const reorderPhotos = (ids: string[]) => call('reorder_photos', { p_ids: ids });

/** Swaps one photo for another, keeping its place. With all slots full the old one has to go first. */
export async function replacePhoto(userId: string, photos: Photo[], index: number, asset: Asset, progress: (p: number) => void): Promise<CallResult> {
  const old = photos[index] as Photo;
  const full = photos.length >= MAX_PHOTOS;
  if (full) {
    const gone = await deletePhoto(old.id);
    if (!gone.ok) return gone;
  }
  const added = await addPhoto(userId, asset, progress);
  if (!added.ok) return added;
  if (!full) {
    const gone = await deletePhoto(old.id);
    if (!gone.ok) return gone;
  }
  const rest = photos.filter((p) => p.id !== old.id).map((p) => p.id);
  rest.splice(index, 0, added.data);
  return reorderPhotos(rest);
}

export async function submitSelfie(userId: string, uri: string, width?: number, height?: number): Promise<CallResult> {
  let path: string | null = null;
  try {
    const small = await compressImage(uri, width, height);
    path = await uploadImage('selfies', userId, small.uri);
    const r = await call('submit_verification', { p_path: path });
    if (!r.ok) await removeFiles('selfies', [path]);
    return r;
  } catch {
    if (path) await supabase.storage.from('selfies').remove([path]);
    return failed();
  }
}
