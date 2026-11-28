/// <reference types="@capacitor/splash-screen" />
/// <reference types="@capacitor/status-bar" />

import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.focusadvantage',
  appName: 'Focus Advantage',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    // iOS uses Capacitor's default local scheme; WKWebView reserves HTTP(S).
  },
  ios: {
    // The shared layout applies the safe-area insets in CSS.
    contentInset: 'never',
    backgroundColor: '#091321',
    preferredContentMode: 'mobile',
    scheme: 'App',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1500,
      launchAutoHide: true,
      backgroundColor: '#091321',
      showSpinner: false,
      androidScaleType: 'CENTER_CROP',
      splashFullScreen: true,
      splashImmersive: true,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#091321',
    },
  },
};

export default config;
