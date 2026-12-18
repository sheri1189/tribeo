jest.mock('react-native-reanimated', () => jest.requireActual('./test/reanimatedMock'));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  selectionAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-secure-store', () => {
  const store: Record<string, string> = {};
  return {
    getItemAsync: jest.fn(async (k: string) => store[k] ?? null),
    setItemAsync: jest.fn(async (k: string, v: string) => {
      store[k] = v;
    }),
    deleteItemAsync: jest.fn(async (k: string) => {
      delete store[k];
    }),
  };
});
jest.mock('@react-native-community/netinfo', () => ({
  addEventListener: jest.fn(() => () => {}),
  fetch: jest.fn(async () => ({ isConnected: true, isInternetReachable: true })),
  useNetInfo: () => ({ isConnected: true, isInternetReachable: true }),
}));
jest.mock('expo-audio', () => ({
  useAudioPlayer: jest.fn(() => ({ play: jest.fn(), pause: jest.fn(), seekTo: jest.fn() })),
  useAudioPlayerStatus: jest.fn(() => ({ playing: false, currentTime: 0, duration: 0, didJustFinish: false })),
  useAudioRecorder: jest.fn(() => ({ record: jest.fn(), stop: jest.fn(), prepareToRecordAsync: jest.fn(), uri: null, currentTime: 0 })),
  useAudioRecorderState: jest.fn(() => ({ isRecording: false, durationMillis: 0, metering: -60 })),
  RecordingPresets: { HIGH_QUALITY: {} },
  requestRecordingPermissionsAsync: jest.fn(async () => ({ granted: true })),
  setAudioModeAsync: jest.fn(async () => undefined),
}));

// Unit tests never talk to Supabase; the real client starts auth timers that outlive the test run.
jest.mock('@/lib/supabase', () => {
  const chain: Record<string, unknown> = {};
  const q = () => chain;
  Object.assign(chain, { select: q, eq: q, order: q, update: q, insert: q, maybeSingle: async () => ({ data: null, error: null }), then: (r: (v: unknown) => void) => r({ data: [], error: null }) });
  return {
    supabase: {
      from: () => chain,
      rpc: async () => ({ data: null, error: null }),
      channel: () => {
        const channel: Record<string, unknown> = {};
        Object.assign(channel, {
          on: () => channel,
          subscribe: (callback?: (status: string) => void) => {
            callback?.('SUBSCRIBED');
            return channel;
          },
          send: async () => 'ok',
        });
        return channel;
      },
      removeChannel: async () => 'ok',
      functions: { invoke: async () => ({ data: { ok: true }, error: null }) },
      auth: {
        getSession: async () => ({ data: { session: null } }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => undefined } } }),
        signOut: async () => ({ error: null }),
      },
      storage: { from: () => ({ upload: async () => ({ error: null }), createSignedUrl: async () => ({ data: null }) }) },
    },
  };
});

jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(async () => undefined),
  getPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  requestPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  getExpoPushTokenAsync: jest.fn(async () => ({ data: 'ExponentPushToken[test]' })),
  setBadgeCountAsync: jest.fn(async () => true),
  getLastNotificationResponseAsync: jest.fn(async () => null),
  addNotificationReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  AndroidImportance: { DEFAULT: 3, MAX: 5 },
  AndroidNotificationVisibility: { PUBLIC: 1 },
}));
jest.mock('react-native-webrtc', () => ({
  RTCPeerConnection: jest.fn(),
  RTCSessionDescription: jest.fn(),
  RTCIceCandidate: jest.fn(),
  RTCView: () => null,
  mediaDevices: { getUserMedia: jest.fn() },
}));

// Sentry ships ESM that Jest can't load; monitoring is off in tests anyway.
jest.mock('@sentry/react-native', () => ({ init: jest.fn(), captureException: jest.fn(), wrap: (c: unknown) => c }));

// Gestures need the native runtime; tests press the buttons that do the same thing.
jest.mock('react-native-gesture-handler', () => {
  const { View } = jest.requireActual('react-native');
  const gesture: object = new Proxy({}, { get: () => () => gesture });
  return { Gesture: { Pan: () => gesture, Tap: () => gesture }, GestureDetector: ({ children }: { children: unknown }) => children, GestureHandlerRootView: View };
});
