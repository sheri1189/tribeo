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

/** Short-lived signed URL for a private object. */
export async function signedUrl(bucket: Bucket, path: string, seconds = 3600): Promise<string | null> {
  const { data } = await supabase.storage.from(bucket).createSignedUrl(path, seconds);
  return data?.signedUrl ?? null;
}
