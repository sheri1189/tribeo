import { Platform } from 'react-native';

export type WebRTCModule = typeof import('react-native-webrtc');
export type {
  MediaStream,
  MediaStreamTrack,
  RTCIceCandidate,
  RTCPeerConnection,
  RTCSessionDescription,
  RTCVideoViewProps,
} from 'react-native-webrtc';

let cached: WebRTCModule | null | undefined;

export async function loadWebRTC(): Promise<WebRTCModule | null> {
  if (Platform.OS === 'web') return null;
  if (cached !== undefined) return cached;
  try {
    const mod = await import('react-native-webrtc');
    if (!mod || typeof mod.RTCPeerConnection !== 'function') {
      cached = null;
      return null;
    }
    cached = mod;
    return mod;
  } catch {
    cached = null;
    return null;
  }
}
