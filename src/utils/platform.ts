export const APK_URL = '/downloads/TechVue-Prototyping.apk';

export type AppPlatform = 'android-app' | 'android-web' | 'ios' | 'desktop';

export function detectPlatform(userAgent = navigator.userAgent, insideApp = 'TechVueAndroid' in window): AppPlatform {
  if (insideApp) return 'android-app';
  if (/iPhone|iPad|iPod/i.test(userAgent)) return 'ios';
  if (/Android/i.test(userAgent)) return 'android-web';
  return 'desktop';
}
