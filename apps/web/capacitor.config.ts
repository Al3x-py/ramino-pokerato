import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'it.ramino.pokerato',
  appName: 'Ramino Pokerato',
  webDir: 'dist',
  backgroundColor: '#07392f',
  ios: { contentInset: 'never', scrollEnabled: false },
  plugins: {
    SocialLogin: { providers: { google: true, apple: true, twitter: false, facebook: false }, logLevel: 1 },
    SplashScreen: { launchAutoHide: true, launchShowDuration: 900, backgroundColor: '#07392f' },
    PushNotifications: { presentationOptions: ['badge', 'sound', 'alert'] }
  }
};
export default config;
