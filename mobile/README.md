# Savdochi — mobil ilova (Android va iPhone)

Ilova **Capacitor** bilan qurilgan: ichida sayt (`https://savdochi-v2.vercel.app`) ochiladi.
Saytdagi har bir yangilik ilovada ham darhol ko'rinadi — ilovani qayta yuklash faqat ilovaning
o'zi (belgi, push, ruxsatlar) o'zgarganda kerak.

Ilovaning o'ziga xos qismi (saytda emas):

- telefon push-bildirishnomalari (Android — Firebase, iPhone — Apple APNs);
- Android "orqaga" tugmasi, internet yo'qligi sahifasi (`www/offline.html`);
- eski versiyada "Ilovani yangilang" oynasi (`APP_MIN_VERSION`);
- saytdagi havolalar ilovada ochiladi (Android App Links, iPhone Universal Links);
- Payme va Click to'lov sahifalari ilova ichida ochiladi va to'lovdan keyin ilovaga qaytadi.

Identifikator: `uz.savdochi.app` (sayt tomonda — `src/lib/appLinks.ts`).

## 1. Kerakli hisoblar

| Hisob | Narxi | Nima uchun |
|---|---|---|
| Google Play Console — play.google.com/console | bir marta 25 $ | Android ilovani chiqarish |
| Apple Developer Program — developer.apple.com/programs | yiliga 99 $ | iPhone ilovani chiqarish, push |
| Firebase — console.firebase.google.com | bepul | Android push-bildirishnomalar |

iPhone ilovasini yig'ish uchun **Mac kompyuter va Xcode** kerak (Apple talabi).

## 2. Push-bildirishnomalarni ulash

**Android (Firebase):**

1. Firebase'da loyiha oching → "Android ilova qo'shish" → paket nomi `uz.savdochi.app`.
2. `google-services.json` faylini yuklab, `mobile/android/app/` papkasiga qo'ying.
3. Project settings → Service accounts → "Generate new private key" → JSON fayl.
4. Vercel → Settings → Environment Variables: `FIREBASE_SERVICE_ACCOUNT` = shu JSON faylning to'liq matni.

**iPhone (Apple APNs):**

1. developer.apple.com → Certificates, IDs & Profiles → Keys → "+" → Apple Push Notifications service (APNs).
2. `.p8` faylni yuklab oling (faqat bir marta beriladi!), Key ID va Team ID ni yozib oling.
3. Vercel: `APNS_KEY` = `.p8` fayl matni, `APNS_KEY_ID` = Key ID, `APPLE_TEAM_ID` = Team ID.
   Xcode'dan to'g'ridan-to'g'ri o'rnatilgan sinov ilovasi uchun vaqtincha `APNS_SANDBOX=1`.
4. Xcode → App → Signing & Capabilities → "+ Capability" → **Push Notifications** va
   **Associated Domains** (`applinks:savdochi-v2.vercel.app`).

Kalitlar faqat Vercel'da saqlanadi — hech qachon kodga yoki chatga yozilmaydi.
Sozlanmagan platformada ilova bildirishnoma ruxsatini so'ramaydi, qolgan hammasi ishlayveradi.

## 3. Android: yig'ish va Google Play'ga yuklash

```bash
cd mobile
npm install
npx cap sync android
npx cap open android
```

Android Studio'da: Build → Generate Signed App Bundle → **Android App Bundle (.aab)** → yangi kalit (keystore)
yarating va uni **xavfsiz joyda saqlang** (yo'qolsa, ilovani yangilab bo'lmaydi).
`.aab` faylni Play Console → Production (yoki Internal testing) ga yuklang.

Play App Signing yoqilgach: Play Console → Setup → App integrity → "App signing key certificate" →
**SHA-256** ni nusxalab, Vercel'ga `ANDROID_CERT_SHA256` deb qo'ying (havolalar ilovada ochilishi uchun).

## 4. iPhone: yig'ish va App Store'ga yuklash (Mac'da)

```bash
cd mobile
npm install
npx cap sync ios
npx cap open ios
```

Xcode'da: App → Signing & Capabilities → Team ni tanlang → Product → Archive → Distribute App →
App Store Connect. Keyin appstoreconnect.apple.com da ilova sahifasini to'ldirib, tekshiruvga yuboring.

Apple tekshiruvchilari uchun sinov hisobi (telefon va parol) "App Review Information" bo'limiga yoziladi.

## 5. Yangi versiya chiqarish

1. Versiyani oshiring: Android — `android/app/build.gradle` (`versionCode` +1, `versionName`),
   iPhone — Xcode → General → Version / Build.
2. Yig'ib, do'konlarga yuklang (3 va 4-bo'limlar).
3. Eski versiyani majburan yangilatish kerak bo'lsa — Vercel: `APP_MIN_VERSION=1.1.0` (masalan)
   va do'kon havolalari: `ANDROID_STORE_URL`, `IOS_STORE_URL`.

## Vercel muhit o'zgaruvchilari (ilova uchun)

| O'zgaruvchi | Ma'nosi |
|---|---|
| `FIREBASE_SERVICE_ACCOUNT` | Android push (Firebase xizmat hisobi JSON) |
| `APNS_KEY`, `APNS_KEY_ID`, `APPLE_TEAM_ID` | iPhone push (Apple .p8 kaliti) |
| `APNS_SANDBOX` | `1` — Xcode'dan o'rnatilgan sinov ilovasi uchun |
| `ANDROID_CERT_SHA256` | Android havolalari (Play App Signing SHA-256) |
| `APP_MIN_VERSION`, `APP_LATEST_VERSION` | eng past ruxsat etilgan / oxirgi versiya |
| `ANDROID_STORE_URL`, `IOS_STORE_URL` | "Yangilash" tugmasi havolalari |
