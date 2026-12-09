import type { CapacitorConfig } from "@capacitor/cli";

/**
 * Savdochi mobil ilovasi: sayt (savdochi-v2.vercel.app) ilova ichida ochiladi — sayt yangilansa ilova ham yangilanadi.
 * appId sayt bilan bir xil bo'lishi kerak: src/lib/appLinks.ts (Android App Links / iPhone Universal Links).
 * Boshqa domen ulansa — SITE_URL ni o'zgartiring va `npx cap sync` qiling.
 */
const SITE_URL = "https://savdochi-v2.vercel.app";

const config: CapacitorConfig = {
  appId: "uz.savdochi.app",
  appName: "Savdochi",
  // Internet yo'q bo'lsa yoki sayt ochilmasa — shu papkadagi sahifa (www/index.html).
  webDir: "www",
  server: {
    url: SITE_URL,
    // Payme va Click to'lov sahifalari ilova ichida ochiladi — to'lovdan keyin foydalanuvchi ilovaga qaytadi.
    allowNavigation: ["savdochi-v2.vercel.app", "checkout.paycom.uz", "test.paycom.uz", "my.click.uz"],
    errorPath: "offline.html",
  },
  android: { allowMixedContent: false },
  ios: { contentInset: "automatic", limitsNavigationsToAppBoundDomains: false },
  plugins: {
    PushNotifications: { presentationOptions: ["badge", "sound", "alert"] },
    SplashScreen: { launchShowDuration: 800, backgroundColor: "#f3f6fb", showSpinner: false },
  },
};

export default config;
