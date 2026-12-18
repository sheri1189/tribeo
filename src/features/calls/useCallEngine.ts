import { useCallback, useEffect, useRef, useState } from 'react';
import NetInfo from '@react-native-community/netinfo';
import { supabase } from '@/lib/supabase';
import { applyCallAudioMode, fetchIceServers, resetCallAudioMode, type CallKind, type IceServer } from './model';
import { loadWebRTC, type MediaStream, type RTCPeerConnection, type WebRTCModule } from './webrtc';

export type RemoteStream = { userId: string; stream: MediaStream };
export type EngineState = 'idle' | 'starting' | 'ready' | 'reconnecting' | 'unsupported' | 'failed';

type SignalPayload = {
  from: string;
  to?: string;
  kind: 'ready' | 'offer' | 'answer' | 'ice';
  sdp?: { type: string; sdp: string };
  candidate?: { candidate: string; sdpMid: string | null; sdpMLineIndex: number | null };
};

export type MeshVideoProfile = { width: number; height: number; frameRate: number; maxBitrate: number };

export function meshVideoProfile(peerCount: number): MeshVideoProfile {
  if (peerCount <= 1) return { width: 1280, height: 720, frameRate: 30, maxBitrate: 1_500_000 };
  if (peerCount <= 3) return { width: 640, height: 480, frameRate: 24, maxBitrate: 700_000 };
  if (peerCount <= 5) return { width: 480, height: 360, frameRate: 20, maxBitrate: 400_000 };
  return { width: 320, height: 240, frameRate: 15, maxBitrate: 220_000 };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function parseSignal(value: unknown): SignalPayload | null {
  if (!value || typeof value !== 'object') return null;
  const p = value as Record<string, unknown>;
  if (typeof p.from !== 'string' || !UUID_RE.test(p.from)) return null;
  if (p.to !== undefined && (typeof p.to !== 'string' || !UUID_RE.test(p.to))) return null;
  if (p.kind !== 'ready' && p.kind !== 'offer' && p.kind !== 'answer' && p.kind !== 'ice') return null;
  const signalKind = p.kind as SignalPayload['kind'];
  const out: SignalPayload = { from: p.from as string, kind: signalKind };
  if (typeof p.to === 'string') out.to = p.to;
  if (p.kind === 'offer' || p.kind === 'answer') {
    const sdp = p.sdp as Record<string, unknown> | undefined;
    if (!sdp || sdp.type !== p.kind || typeof sdp.sdp !== 'string' || !sdp.sdp || sdp.sdp.length > 100_000) return null;
    out.sdp = { type: sdp.type as string, sdp: sdp.sdp };
  }
  if (p.kind === 'ice') {
    const candidate = p.candidate as Record<string, unknown> | undefined;
    if (!candidate || typeof candidate.candidate !== 'string' || candidate.candidate.length > 2_000) return null;
    if (candidate.sdpMid !== null && candidate.sdpMid !== undefined && typeof candidate.sdpMid !== 'string') return null;
    if (
      candidate.sdpMLineIndex !== null &&
      candidate.sdpMLineIndex !== undefined &&
      (typeof candidate.sdpMLineIndex !== 'number' || !Number.isInteger(candidate.sdpMLineIndex))
    ) {
      return null;
    }
    out.candidate = {
      candidate: candidate.candidate,
      sdpMid: typeof candidate.sdpMid === 'string' ? candidate.sdpMid : null,
      sdpMLineIndex: typeof candidate.sdpMLineIndex === 'number' ? candidate.sdpMLineIndex : null,
    };
  }
  return out;
}

export function useCallEngine({
  callId,
  userId,
  kind,
  active,
  peerIds,
}: {
  callId: string | null;
  userId: string;
  kind: CallKind;
  active: boolean;
  peerIds?: string[];
}) {
  const [engineState, setEngineState] = useState<EngineState>('idle');
  const [webRtc, setWebRtc] = useState<WebRTCModule | null>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<RemoteStream[]>([]);
  const [muted, setMuted] = useState(false);
  const [cameraOn, setCameraOn] = useState(kind === 'video');
  const [frontCamera, setFrontCamera] = useState(true);
  const [speakerOn, setSpeakerOn] = useState(kind === 'video');

  const rtcRef = useRef<WebRTCModule | null>(null);
  const localRef = useRef<MediaStream | null>(null);
  const remoteRef = useRef(new Map<string, MediaStream>());
  const peersRef = useRef(new Map<string, RTCPeerConnection>());
  const pendingIceRef = useRef(new Map<string, NonNullable<SignalPayload['candidate']>[]>());
  const offeringRef = useRef(new Set<string>());
  const iceServersRef = useRef<IceServer[]>([]);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const mutedRef = useRef(false);
  const cameraRef = useRef(kind === 'video');
  const peerIdsKey = peerIds ? [...peerIds].sort().join(',') : '';

  const sendSignal = useCallback(
    (payload: Omit<SignalPayload, 'from'>) => {
      if (!channelRef.current || !userId) return;
      void channelRef.current.send({
        type: 'broadcast',
        event: 'signal',
        payload: { ...payload, from: userId },
      });
    },
    [userId],
  );

  const removePeer = useCallback((peerId: string) => {
    const pc = peersRef.current.get(peerId);
    if (pc) {
      try {
        pc.close();
      } catch {
        pc.close();
      }
      peersRef.current.delete(peerId);
    }
    pendingIceRef.current.delete(peerId);
    offeringRef.current.delete(peerId);
    const stream = remoteRef.current.get(peerId);
    if (stream) {
      for (const track of stream.getTracks()) track.stop();
      stream.release();
      remoteRef.current.delete(peerId);
    }
    setRemoteStreams((prev) => prev.filter((r) => r.userId !== peerId));
  }, []);

  const cleanup = useCallback(() => {
    for (const peerId of [...peersRef.current.keys()]) removePeer(peerId);
    pendingIceRef.current.clear();
    offeringRef.current.clear();
    if (localRef.current) {
      for (const track of localRef.current.getTracks()) track.stop();
      localRef.current.release();
      localRef.current = null;
    }
    setLocalStream(null);
    setRemoteStreams([]);
    if (channelRef.current) {
      void supabase.removeChannel(channelRef.current);
      channelRef.current = null;
    }
    void resetCallAudioMode();
  }, [removePeer]);

  const makeOffer = useCallback(
    async (peerId: string, pc: RTCPeerConnection, iceRestart = false) => {
      if (offeringRef.current.has(peerId)) return;
      if (pc.signalingState !== 'stable' && !iceRestart) return;
      offeringRef.current.add(peerId);
      try {
        const offer = await pc.createOffer(iceRestart ? { iceRestart: true } : {});
        if (pc.signalingState !== 'stable' && !iceRestart) return;
        await pc.setLocalDescription(offer);
        if (offer.sdp) {
          sendSignal({ to: peerId, kind: 'offer', sdp: { type: offer.type ?? 'offer', sdp: offer.sdp } });
        }
      } catch {
        setEngineState('reconnecting');
      } finally {
        offeringRef.current.delete(peerId);
      }
    },
    [sendSignal],
  );

  const ensurePeer = useCallback(
    (peerId: string): RTCPeerConnection | null => {
      const existing = peersRef.current.get(peerId);
      if (existing) return existing;
      const mod = rtcRef.current;
      if (!mod) return null;

      const pc = new mod.RTCPeerConnection({ iceServers: iceServersRef.current });
      if (localRef.current) {
        const profile = meshVideoProfile(peersRef.current.size + 1);
        for (const track of localRef.current.getTracks()) {
          const sender = pc.addTrack(track, localRef.current);
          if (track.kind === 'video') {
            const params = sender.getParameters();
            params.encodings = (params.encodings?.length ? params.encodings : [{ active: true }]).map((encoding) => ({
              ...encoding,
              maxBitrate: profile.maxBitrate,
              maxFramerate: profile.frameRate,
            }));
            void sender.setParameters(params).catch(() => undefined);
          }
        }
      }

      pc.addEventListener('icecandidate', (ev) => {
        if (!ev.candidate) return;
        sendSignal({
          to: peerId,
          kind: 'ice',
          candidate: {
            candidate: ev.candidate.candidate,
            sdpMid: ev.candidate.sdpMid ?? null,
            sdpMLineIndex: ev.candidate.sdpMLineIndex ?? null,
          },
        });
      });

      pc.addEventListener('track', (ev) => {
        const stream = ev.streams[0];
        if (!stream) return;
        remoteRef.current.set(peerId, stream);
        setRemoteStreams((prev) => [...prev.filter((r) => r.userId !== peerId), { userId: peerId, stream }]);
      });

      pc.addEventListener('iceconnectionstatechange', () => {
        if (pc.iceConnectionState === 'disconnected' || pc.iceConnectionState === 'failed') {
          setEngineState('reconnecting');
          if (userId < peerId) void makeOffer(peerId, pc, true);
        } else if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
          setEngineState('ready');
        } else if (pc.iceConnectionState === 'closed') {
          removePeer(peerId);
        }
      });

      peersRef.current.set(peerId, pc);
      return pc;
    },
    [makeOffer, removePeer, sendSignal, userId],
  );

  const flushIce = useCallback(async (peerId: string, pc: RTCPeerConnection) => {
    const mod = rtcRef.current;
    const queued = pendingIceRef.current.get(peerId) ?? [];
    if (!mod || !queued.length) return;
    pendingIceRef.current.delete(peerId);
    for (const candidate of queued) {
      await pc.addIceCandidate(new mod.RTCIceCandidate(candidate)).catch(() => undefined);
    }
  }, []);

  useEffect(() => {
    if (!active || !peerIdsKey) return;
    const allowed = new Set(peerIdsKey.split(','));
    for (const peerId of [...peersRef.current.keys()]) {
      if (!allowed.has(peerId)) removePeer(peerId);
    }
  }, [active, peerIdsKey, removePeer]);

  useEffect(() => {
    if (!active || !callId || !userId) return;
    let alive = true;
    let readyTimer: ReturnType<typeof setInterval> | null = null;

    const start = async () => {
      setEngineState('starting');
      const mod = await loadWebRTC();
      if (!alive) return;
      if (!mod) {
        setEngineState('unsupported');
        return;
      }
      rtcRef.current = mod;
      setWebRtc(mod);

      try {
        await applyCallAudioMode(kind === 'video');
        const ice = await fetchIceServers();
        if (!alive) return;
        iceServersRef.current = ice.iceServers;

        const profile = meshVideoProfile(peerIdsKey ? peerIdsKey.split(',').length : 1);
        const stream = await mod.mediaDevices.getUserMedia({
          audio: true,
          video:
            kind === 'video'
              ? {
                  facingMode: 'user',
                  width: profile.width,
                  height: profile.height,
                  frameRate: profile.frameRate,
                }
              : false,
        });
        if (!alive) {
          stream.getTracks().forEach((track) => track.stop());
          stream.release();
          return;
        }
        for (const track of stream.getAudioTracks()) track.enabled = !mutedRef.current;
        for (const track of stream.getVideoTracks()) track.enabled = cameraRef.current;
        localRef.current = stream;
        setLocalStream(stream);

        const ch = supabase
          .channel(`call:${callId}`, { config: { private: true, broadcast: { self: false } } })
          .on('broadcast', { event: 'signal' }, (msg) => {
            void (async () => {
              const payload = parseSignal(msg.payload);
              if (!payload || payload.from === userId) return;
              if (payload.to && payload.to !== userId) return;
              if (peerIdsKey && !peerIdsKey.split(',').includes(payload.from)) return;

              const pc = ensurePeer(payload.from);
              if (!pc || !rtcRef.current) return;

              try {
                if (payload.kind === 'ready') {
                  if (userId < payload.from) await makeOffer(payload.from, pc);
                } else if (payload.kind === 'offer' && payload.sdp) {
                  if (pc.signalingState === 'have-local-offer') {
                    if (userId < payload.from) return;
                    await pc.setLocalDescription(new rtcRef.current.RTCSessionDescription({ type: 'rollback', sdp: '' }));
                  }
                  await pc.setRemoteDescription(new rtcRef.current.RTCSessionDescription(payload.sdp));
                  await flushIce(payload.from, pc);
                  const answer = await pc.createAnswer();
                  await pc.setLocalDescription(answer);
                  if (answer.sdp) {
                    sendSignal({ to: payload.from, kind: 'answer', sdp: { type: answer.type ?? 'answer', sdp: answer.sdp } });
                  }
                } else if (payload.kind === 'answer' && payload.sdp) {
                  if (pc.signalingState !== 'have-local-offer') return;
                  await pc.setRemoteDescription(new rtcRef.current.RTCSessionDescription(payload.sdp));
                  await flushIce(payload.from, pc);
                } else if (payload.kind === 'ice' && payload.candidate) {
                  if (pc.remoteDescription) {
                    await pc.addIceCandidate(new rtcRef.current.RTCIceCandidate(payload.candidate)).catch(() => undefined);
                  } else {
                    const list = pendingIceRef.current.get(payload.from) ?? [];
                    if (list.length < 100) list.push(payload.candidate);
                    pendingIceRef.current.set(payload.from, list);
                  }
                }
              } catch {
                setEngineState('reconnecting');
              }
            })();
          })
          .subscribe((status) => {
            if (!alive) return;
            if (status === 'SUBSCRIBED') {
              setEngineState('ready');
              sendSignal({ kind: 'ready' });
              if (readyTimer) clearInterval(readyTimer);
              readyTimer = setInterval(() => {
                const connected = [...peersRef.current.values()].some(
                  (pc) => pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed',
                );
                if (!connected || peersRef.current.size === 0) sendSignal({ kind: 'ready' });
              }, 2_000);
            } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
              setEngineState('reconnecting');
            }
          });

        channelRef.current = ch;
      } catch {
        if (alive) setEngineState('failed');
      }
    };

    void start();

    const unsubNet = NetInfo.addEventListener((net) => {
      if (!net.isConnected || !peersRef.current.size) return;
      for (const [peerId, pc] of peersRef.current.entries()) {
        if (pc.iceConnectionState === 'disconnected' || pc.iceConnectionState === 'failed') {
          setEngineState('reconnecting');
          if (userId < peerId) void makeOffer(peerId, pc, true);
          else sendSignal({ kind: 'ready' });
        }
      }
    });

    return () => {
      alive = false;
      if (readyTimer) clearInterval(readyTimer);
      unsubNet();
      cleanup();
    };
  }, [active, callId, cleanup, ensurePeer, flushIce, kind, makeOffer, peerIdsKey, sendSignal, userId]);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      mutedRef.current = next;
      for (const track of localRef.current?.getAudioTracks() ?? []) track.enabled = !next;
      return next;
    });
  }, []);

  const applyMuted = useCallback((next: boolean) => {
    mutedRef.current = next;
    setMuted(next);
    for (const track of localRef.current?.getAudioTracks() ?? []) track.enabled = !next;
  }, []);

  const toggleCamera = useCallback(() => {
    if (kind !== 'video') return;
    setCameraOn((prev) => {
      const next = !prev;
      cameraRef.current = next;
      for (const track of localRef.current?.getVideoTracks() ?? []) track.enabled = next;
      return next;
    });
  }, [kind]);

  const switchCamera = useCallback(() => {
    const tracks = localRef.current?.getVideoTracks() ?? [];
    if (!tracks.length) return;
    const next = !frontCamera;
    void Promise.all(
      tracks.map(async (track) => {
        try {
          await track.applyConstraints({ facingMode: next ? 'user' : 'environment' });
        } catch {
          track._switchCamera();
        }
      }),
    )
      .then(() => setFrontCamera(next))
      .catch(() => undefined);
  }, [frontCamera]);

  const toggleSpeaker = useCallback(() => {
    setSpeakerOn((prev) => {
      const next = !prev;
      void applyCallAudioMode(next);
      return next;
    });
  }, []);

  return {
    engineState,
    localStream,
    remoteStreams,
    muted,
    cameraOn,
    frontCamera,
    speakerOn,
    toggleMute,
    applyMuted,
    toggleCamera,
    switchCamera,
    toggleSpeaker,
    cleanup,
    WebRTC: webRtc,
  };
}
