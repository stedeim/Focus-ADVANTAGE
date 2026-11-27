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
    contentInset: 'automatic',
    backgroundColor: '#050B15',
    preferredContentMode: 'mobile',
    scheme: 'App',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1500,
      launchAutoHide: true,
      backgroundColor: '#050B15',
      showSpinner: false,
      androidScaleType: 'CENTER_CROP',
      splashFullScreen: true,
      splashImmersive: true,
    },
    StatusBar: {
      style: 'LIGHT',
      backgroundColor: '#050B15',
    },
  },
};

export default config;
