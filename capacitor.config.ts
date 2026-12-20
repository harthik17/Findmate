import { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'ai.findmate.app',
  appName: 'FindMate',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    // Allow mixed content for local development (remove for production)
    cleartext: false,
  },
  android: {
    // Minimum Android API level 24 = Android 7.0+
    minSdkVersion: 24,
    // Target API level 34 = Android 14
    targetSdkVersion: 34,
    buildTools: '34.0.0',
    // Allow back button behavior
    allowMixedContent: false,
    // Use dark status bar text (our app is dark themed)
    useLegacyBridge: false,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 2000,
      launchAutoHide: true,
      backgroundColor: '#0A0E17',
      androidSplashResourceName: 'splash',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
      splashFullScreen: true,
      splashImmersive: true,
    },
    StatusBar: {
      style: 'Dark',
      backgroundColor: '#0A0E17',
    },
    // Allow localStorage and IndexedDB (used by mock mode)
    LocalStorage: {},
    GoogleAuth: {
      scopes: ['profile', 'email'],
      serverClientId: '386658954192-vu3oo2l413tt2j0fr3fhjm5c5udtv2n0.apps.googleusercontent.com',
      forceCodeForRefreshToken: true,
    },
  },
};

export default config;
