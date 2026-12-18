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

export function useCallEngine({
  callId,
  userId,
  kind,
  active,
}: {
  callId: string | null;
  userId: string;
  kind: CallKind;
  active: boolean;
}) {
  const [engineState, setEngineState] = useState<EngineState>('idle');
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<RemoteStream[]>([]);
  const [muted, setMuted] = useState(false);
  const [cameraOn, setCameraOn] = useState(kind === 'video');
  const [frontCamera, setFrontCamera] = useState(true);
  const [speakerOn, setSpeakerOn] = useState(kind === 'video');

  const rtcRef = useRef<WebRTCModule | null>(null);
  const localRef = useRef<MediaStream | null>(null);
  const peersRef = useRef(new Map<string, RTCPeerConnection>());
  const pendingIceRef = useRef(new Map<string, SignalPayload['candidate'][]>());
  const iceServersRef = useRef<IceServer[]>([]);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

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

  const cleanup = useCallback(() => {
    for (const pc of peersRef.current.values()) {
      try {
        pc.close();
      } catch {
        undefined;
      }
    }
    peersRef.current.clear();
    pendingIceRef.current.clear();
    if (localRef.current) {
      for (const track of localRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          undefined;
        }
      }
      try {
        localRef.current.release();
      } catch {
        undefined;
      }
      localRef.current = null;
    }
    setLocalStream(null);
    setRemoteStreams([]);
    if (channelRef.current) {
      void supabase.removeChannel(channelRef.current);
      channelRef.current = null;
    }
    void resetCallAudioMode();
  }, []);

  const ensurePeer = useCallback(
    (peerId: string): RTCPeerConnection | null => {
      const existing = peersRef.current.get(peerId);
      if (existing) return existing;
      const mod = rtcRef.current;
      if (!mod) return null;

      const pc = new mod.RTCPeerConnection({ iceServers: iceServersRef.current });
      if (localRef.current) {
        for (const track of localRef.current.getTracks()) {
          pc.addTrack(track, localRef.current);
        }
      }

      pc.addEventListener('icecandidate', (ev) => {
        if (!ev.candidate) return;
        sendSignal({
          to: peerId,
          kind: 'ice',
          candidate: {
            candidate: ev.candidate.candidate,
            sdpMid: ev.candidate.sdpMid,
            sdpMLineIndex: ev.candidate.sdpMLineIndex,
          },
        });
      });

      pc.addEventListener('track', (ev) => {
        const stream = ev.streams[0];
        if (!stream) return;
        setRemoteStreams((prev) => {
          const filtered = prev.filter((r) => r.userId !== peerId);
          return [...filtered, { userId: peerId, stream }];
        });
      });

      pc.addEventListener('iceconnectionstatechange', () => {
        if (pc.iceConnectionState === 'disconnected' || pc.iceConnectionState === 'failed') {
          setEngineState('reconnecting');
          if (userId < peerId) {
            void pc
              .createOffer({ iceRestart: true })
              .then(async (offer) => {
                await pc.setLocalDescription(offer);
                if (offer.sdp) sendSignal({ to: peerId, kind: 'offer', sdp: { type: offer.type ?? 'offer', sdp: offer.sdp } });
              })
              .catch(() => undefined);
          }
        } else if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
          setEngineState('ready');
        }
      });

      peersRef.current.set(peerId, pc);
      return pc;
    },
    [sendSignal, userId],
  );

  const flushIce = useCallback(async (peerId: string, pc: RTCPeerConnection) => {
    const mod = rtcRef.current;
    const queued = pendingIceRef.current.get(peerId) ?? [];
    if (!mod || !queued.length) return;
    pendingIceRef.current.delete(peerId);
    for (const c of queued) {
      if (!c) continue;
      await pc.addIceCandidate(new mod.RTCIceCandidate(c)).catch(() => undefined);
    }
  }, []);

  useEffect(() => {
    if (!active || !callId || !userId) return;
    let alive = true;

    const start = async () => {
      setEngineState('starting');
      const mod = await loadWebRTC();
      if (!alive) return;
      if (!mod) {
        setEngineState('unsupported');
        return;
      }
      rtcRef.current = mod;

      try {
        await applyCallAudioMode(kind === 'video');
        const ice = await fetchIceServers();
        if (!alive) return;
        iceServersRef.current = ice.iceServers;

        const stream = await mod.mediaDevices.getUserMedia({
          audio: true,
          video: kind === 'video' ? { facingMode: 'user', width: 640, height: 480, frameRate: 24 } : false,
        });
        if (!alive) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }
        localRef.current = stream;
        setLocalStream(stream);
        setCameraOn(kind === 'video');
        setMuted(false);

        const ch = supabase
          .channel(`call:${callId}`, { config: { broadcast: { self: false } } })
          .on('broadcast', { event: 'signal' }, async (msg) => {
            const payload = msg.payload as SignalPayload | undefined;
            if (!payload || payload.from === userId) return;
            if (payload.to && payload.to !== userId) return;

            const pc = ensurePeer(payload.from);
            if (!pc || !rtcRef.current) return;

            if (payload.kind === 'ready') {
              if (userId < payload.from) {
                const offer = await pc.createOffer({});
                await pc.setLocalDescription(offer);
                if (offer.sdp) {
                  sendSignal({ to: payload.from, kind: 'offer', sdp: { type: offer.type ?? 'offer', sdp: offer.sdp } });
                }
              }
            } else if (payload.kind === 'offer' && payload.sdp) {
              await pc.setRemoteDescription(new rtcRef.current.RTCSessionDescription(payload.sdp));
              await flushIce(payload.from, pc);
              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);
              if (answer.sdp) {
                sendSignal({ to: payload.from, kind: 'answer', sdp: { type: answer.type ?? 'answer', sdp: answer.sdp } });
              }
            } else if (payload.kind === 'answer' && payload.sdp) {
              await pc.setRemoteDescription(new rtcRef.current.RTCSessionDescription(payload.sdp));
              await flushIce(payload.from, pc);
            } else if (payload.kind === 'ice' && payload.candidate) {
              if (pc.remoteDescription) {
                await pc.addIceCandidate(new rtcRef.current.RTCIceCandidate(payload.candidate)).catch(() => undefined);
              } else {
                const list = pendingIceRef.current.get(payload.from) ?? [];
                list.push(payload.candidate);
                pendingIceRef.current.set(payload.from, list);
              }
            }
          })
          .subscribe((status) => {
            if (status === 'SUBSCRIBED') {
              setEngineState('ready');
              sendSignal({ kind: 'ready' });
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
          void pc
            .createOffer({ iceRestart: true })
            .then(async (offer) => {
              await pc.setLocalDescription(offer);
              if (offer.sdp) sendSignal({ to: peerId, kind: 'offer', sdp: { type: offer.type ?? 'offer', sdp: offer.sdp } });
            })
            .catch(() => undefined);
        }
      }
    });

    return () => {
      alive = false;
      unsubNet();
      cleanup();
    };
  }, [active, callId, cleanup, ensurePeer, flushIce, kind, sendSignal, userId]);

  const toggleMute = () => {
    const next = !muted;
    for (const track of localRef.current?.getAudioTracks() ?? []) {
      track.enabled = !next;
    }
    setMuted(next);
  };

  const toggleCamera = () => {
    if (kind !== 'video') return;
    const next = !cameraOn;
    for (const track of localRef.current?.getVideoTracks() ?? []) {
      track.enabled = next;
    }
    setCameraOn(next);
  };

  const switchCamera = () => {
    const next = !frontCamera;
    for (const track of localRef.current?.getVideoTracks() ?? []) {
      void track.applyConstraints({ facingMode: next ? 'user' : 'environment' }).catch(() => {
        track._switchCamera();
      });
    }
    setFrontCamera(next);
  };

  const toggleSpeaker = () => {
    const next = !speakerOn;
    setSpeakerOn(next);
    void applyCallAudioMode(next);
  };

  return {
    engineState,
    localStream,
    remoteStreams,
    muted,
    cameraOn,
    frontCamera,
    speakerOn,
    toggleMute,
    toggleCamera,
    switchCamera,
    toggleSpeaker,
    cleanup,
    WebRTC: rtcRef.current,
  };
}
