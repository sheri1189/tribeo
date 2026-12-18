// The app name lives in src/config/brand.json; APP_NAME in the environment overrides it.
const fs = require('fs');
const brand = require('./src/config/brand.json');

const APP_NAME = process.env.APP_NAME || brand.APP_NAME;
const BG_DARK = '#0E0F14';
const PRIMARY = '#5B3DF5';
const EAS_PROJECT_ID = process.env.EXPO_PUBLIC_EAS_PROJECT_ID || process.env.EAS_PROJECT_ID || '';
const GOOGLE_SERVICES_FILE = fs.existsSync('./google-services.json')
  ? './google-services.json'
  : undefined;
const GOOGLE_SERVICE_INFO_FILE = fs.existsSync('./GoogleService-Info.plist')
  ? './GoogleService-Info.plist'
  : undefined;

module.exports = {
  expo: {
    name: APP_NAME,
    slug: brand.SLUG,
    version: '2.0.0',
    orientation: 'portrait',
    icon: './assets/images/icon.png',
    scheme: brand.SCHEME,
    userInterfaceStyle: 'automatic',
    backgroundColor: BG_DARK,
    extra: { appName: APP_NAME, ...(EAS_PROJECT_ID ? { eas: { projectId: EAS_PROJECT_ID } } : {}) },
    ios: {
      supportsTablet: false,
      bundleIdentifier: brand.BUNDLE_ID,
      ...(GOOGLE_SERVICE_INFO_FILE ? { googleServicesFile: GOOGLE_SERVICE_INFO_FILE } : {}),
      infoPlist: {
        NSCameraUsageDescription: `${APP_NAME} uses the camera for profile photos, your private verification selfie, and video calls.`,
        NSMicrophoneUsageDescription: `${APP_NAME} uses the microphone for voice messages and calls.`,
        NSPhotoLibraryUsageDescription: `${APP_NAME} lets you choose photos to share.`,
        UIBackgroundModes: ['audio', 'voip', 'remote-notification'],
        NSLocationWhenInUseUsageDescription: `${APP_NAME} uses your location to show people and meetups near you. Your exact location is never shown to others.`,
      },
    },
    android: {
      package: brand.BUNDLE_ID,
      ...(GOOGLE_SERVICES_FILE ? { googleServicesFile: GOOGLE_SERVICES_FILE } : {}),
      permissions: [
        'android.permission.USE_FULL_SCREEN_INTENT',
        'android.permission.FOREGROUND_SERVICE',
        'android.permission.FOREGROUND_SERVICE_MICROPHONE',
        'android.permission.FOREGROUND_SERVICE_CAMERA',
        'android.permission.MANAGE_OWN_CALLS',
      ],
      adaptiveIcon: {
        backgroundColor: PRIMARY,
        foregroundImage: './assets/images/android-icon-foreground.png',
        monochromeImage: './assets/images/android-icon-monochrome.png',
      },
      predictiveBackGestureEnabled: false,
    },
    web: { output: 'single', favicon: './assets/images/favicon.png', bundler: 'metro' },
    plugins: [
      'expo-router',
      'expo-secure-store',
      'expo-localization',
      [
        'expo-splash-screen',
        { backgroundColor: BG_DARK, image: './assets/images/splash-icon.png', imageWidth: 180 },
      ],
      'expo-audio',
      '@react-native-community/datetimepicker',
      'expo-web-browser',
      'expo-font',
      'expo-sharing',
      [
        'expo-notifications',
        {
          color: PRIMARY,
          sounds: ['chime', 'pop', 'bell', 'gentle']
            .map((name) => `./assets/sounds/${name}.wav`)
            .filter((file) => fs.existsSync(file)),
        },
      ],
      [
        '@config-plugins/react-native-webrtc',
        {
          cameraPermission: `${APP_NAME} uses the camera for video calls.`,
          microphonePermission: `${APP_NAME} uses the microphone for voice and video calls.`,
        },
      ],
      '@react-native-firebase/app',
      '@react-native-firebase/messaging',
      '@config-plugins/react-native-callkeep',
      './plugins/withVoipPush',
      '@sentry/react-native',
      'expo-asset',
      [
        'expo-contacts',
        {
          contactsPermission: `${APP_NAME} checks your contacts only when you ask, to find friends already here. Your address book is never stored.`,
        },
      ],
    ],
    experiments: { typedRoutes: true },
    runtimeVersion: { policy: 'fingerprint' },
  },
};
