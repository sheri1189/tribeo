import * as Crypto from 'expo-crypto';
import { supabase } from './supabase';

export type Bucket = 'selfies' | 'photos' | 'responses' | 'voice';

/** Uploads a local file to a private bucket. Returns the storage path (never a public URL). */
export async function uploadFile(bucket: Bucket, folder: string, uri: string, ext: string, contentType: string): Promise<string> {
  const path = `${folder}/${Crypto.randomUUID()}.${ext}`;
  const body = await (await fetch(uri)).arrayBuffer();
  const { error } = await supabase.storage.from(bucket).upload(path, body, { contentType, upsert: false });
  if (error) throw new Error(error.message);
  return path;
}

export const uploadImage = (bucket: Bucket, folder: string, uri: string) => uploadFile(bucket, folder, uri, 'jpg', 'image/jpeg');

/** Removes everything the signed-in user uploaded. Throws if any file could not be removed. */
export async function removeMyFiles(): Promise<void> {
  const begun = await supabase.rpc('begin_erasure');
  if (begun.error) throw new Error(begun.error.message);
  const { data, error } = await supabase.rpc('my_files');
  if (error) throw new Error(error.message);
  for (const bucket of ['selfies', 'photos', 'responses', 'voice'] as const) {
    const paths = (data ?? []).filter((f) => f.bucket === bucket).map((f) => f.path);
    if (!paths.length) continue;
    const res = await supabase.storage.from(bucket).remove(paths);
    if (res.error) throw new Error(res.error.message);
  }
}

/** Short-lived signed URL for a private object. */
export async function signedUrl(bucket: Bucket, path: string, seconds = 3600): Promise<string | null> {
  const { data } = await supabase.storage.from(bucket).createSignedUrl(path, seconds);
  return data?.signedUrl ?? null;
}
