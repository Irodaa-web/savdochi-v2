import "server-only";
import { connect } from "node:http2";
import { importPKCS8, SignJWT } from "jose";
import { IOS_BUNDLE_ID } from "@/lib/appLinks";
import { connectDb } from "@/lib/db";
import { DeviceToken, type DevicePlatform } from "@/models/DeviceToken";

/**
 * Mobil ilovaga push:
 * - Android — Firebase Cloud Messaging HTTP v1. Vercel: FIREBASE_SERVICE_ACCOUNT — Firebase xizmat hisobi JSON'i (to'liq matn).
 * - iPhone — to'g'ridan-to'g'ri Apple (APNs): ilova Apple tokenini beradi. Vercel: APNS_KEY (.p8 fayl matni), APNS_KEY_ID,
 *   APPLE_TEAM_ID; sinov (Xcode'dan o'rnatilgan) ilova uchun APNS_SANDBOX=1.
 * Sozlanmagan platformaga hech narsa yuborilmaydi (sayt ishlashda davom etadi).
 * APNS_HOST, FCM_TOKEN_URL, FCM_API — faqat lokal sinov uchun (soxta serverlar); production'da qo'yilmaydi.
 */
type ServiceAccount = { project_id: string; client_email: string; private_key: string };

function serviceAccount(): ServiceAccount | null {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT?.trim();
  if (!raw) return null;
  try {
    const sa = JSON.parse(raw.startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8")) as Partial<ServiceAccount>;
    return sa.project_id && sa.client_email && sa.private_key ? (sa as ServiceAccount) : null;
  } catch {
    console.error("FIREBASE_SERVICE_ACCOUNT: JSON o'qilmadi");
    return null;
  }
}

type ApnsConfig = { key: string; keyId: string; teamId: string; topic: string; host: string };

function apnsConfig(): ApnsConfig | null {
  const raw = process.env.APNS_KEY?.trim();
  const keyId = process.env.APNS_KEY_ID?.trim();
  const teamId = process.env.APPLE_TEAM_ID?.trim();
  if (!raw || !keyId || !teamId) return null;
  const key = raw.includes("BEGIN PRIVATE KEY") ? raw.replace(/\\n/g, "\n") : Buffer.from(raw, "base64").toString("utf8");
  return { key, keyId, teamId, topic: process.env.IOS_BUNDLE_ID?.trim() || IOS_BUNDLE_ID, host: process.env.APNS_HOST?.trim() || (process.env.APNS_SANDBOX === "1" ? "https://api.sandbox.push.apple.com" : "https://api.push.apple.com") };
}

/** Qaysi platformalarga push sozlangan (ilova shunga qarab ruxsat so'raydi). */
export function nativePushEnabled(): { android: boolean; ios: boolean } {
  return { android: serviceAccount() !== null, ios: apnsConfig() !== null };
}

let tokenCache: { value: string; until: number } | null = null;

/** Google OAuth2 kirish tokeni (1 soat; 5 daqiqa oldin yangilanadi). */
async function accessToken(sa: ServiceAccount): Promise<string> {
  if (tokenCache && tokenCache.until > Date.now()) return tokenCache.value;
  const now = Math.floor(Date.now() / 1000);
  const assertion = await new SignJWT({ scope: "https://www.googleapis.com/auth/firebase.messaging" })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(sa.client_email)
    .setSubject(sa.client_email)
    .setAudience("https://oauth2.googleapis.com/token")
    .setIssuedAt(now)
    .setExpirationTime(now + 3600)
    .sign(await importPKCS8(sa.private_key.replace(/\\n/g, "\n"), "RS256"));
  const res = await fetch(process.env.FCM_TOKEN_URL?.trim() || "https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`FCM token ${res.status}`);
  const data = (await res.json()) as { access_token: string; expires_in: number };
  tokenCache = { value: data.access_token, until: Date.now() + (data.expires_in - 300) * 1000 };
  return data.access_token;
}

export async function saveDeviceToken(userId: string, token: string, platform: DevicePlatform): Promise<void> {
  await connectDb();
  await DeviceToken.updateOne({ token }, { $set: { user: userId, platform } }, { upsert: true });
}

export async function removeDeviceToken(userId: string, token: string): Promise<void> {
  await connectDb();
  await DeviceToken.deleteOne({ user: userId, token });
}

/** Foydalanuvchining barcha telefonlariga yuboradi. Eskirgan (o'chirilgan ilova) tokenlar o'chiriladi. */
export async function sendNativePush(userId: unknown, message: { title: string; body: string; link: string }): Promise<void> {
  const devices = await DeviceToken.find({ user: userId }, { token: 1, platform: 1 }).lean();
  const ios = devices.filter((d) => d.platform === "ios");
  const android = devices.filter((d) => d.platform !== "ios");
  await Promise.all([sendFcm(android, message), sendApns(ios, message)]);
}

type Device = { _id: unknown; token: string };

async function sendFcm(devices: Device[], message: { title: string; body: string; link: string }): Promise<void> {
  const sa = serviceAccount();
  if (!sa || !devices.length) return;
  let bearer: string;
  try {
    bearer = await accessToken(sa);
  } catch (error) {
    console.error("fcm auth failed", error);
    return;
  }
  await Promise.all(
    devices.map(async (d) => {
      try {
        const res = await fetch(`${process.env.FCM_API?.trim() || "https://fcm.googleapis.com"}/v1/projects/${sa.project_id}/messages:send`, {
          method: "POST",
          headers: { authorization: `Bearer ${bearer}`, "content-type": "application/json" },
          body: JSON.stringify({
            message: {
              token: d.token,
              notification: { title: message.title, body: message.body },
              data: { link: message.link || "/" },
              android: { priority: "high", notification: { sound: "default" } },
              apns: { payload: { aps: { sound: "default" } } },
            },
          }),
          signal: AbortSignal.timeout(10_000),
        });
        // 404 UNREGISTERED / 400 INVALID_ARGUMENT (token buzuq) — token endi ishlamaydi.
        if (res.status === 404 || (res.status === 400 && (await res.text()).includes("registration token"))) await DeviceToken.deleteOne({ _id: d._id });
        else if (!res.ok) console.error("fcm send failed", res.status);
      } catch (error) {
        console.error("fcm send failed", error);
      }
    }),
  );
}

/* ------------------------------------------------------------------ */
/* Apple Push Notification service (HTTP/2, token bilan)                */
/* ------------------------------------------------------------------ */

let apnsJwt: { value: string; until: number } | null = null;

/** APNs provayder tokeni (ES256). Apple 20–60 daqiqada bir yangilashni talab qiladi — 40 daqiqa saqlanadi. */
async function apnsToken(c: ApnsConfig): Promise<string> {
  if (apnsJwt && apnsJwt.until > Date.now()) return apnsJwt.value;
  const value = await new SignJWT({})
    .setProtectedHeader({ alg: "ES256", kid: c.keyId })
    .setIssuer(c.teamId)
    .setIssuedAt()
    .sign(await importPKCS8(c.key, "ES256"));
  apnsJwt = { value, until: Date.now() + 40 * 60_000 };
  return value;
}

async function sendApns(devices: Device[], message: { title: string; body: string; link: string }): Promise<void> {
  const c = apnsConfig();
  if (!c || !devices.length) return;
  let bearer: string;
  try {
    bearer = await apnsToken(c);
  } catch (error) {
    console.error("apns auth failed", error);
    return;
  }
  const session = connect(c.host);
  session.on("error", (error) => console.error("apns connection", error));
  const payload = JSON.stringify({ aps: { alert: { title: message.title, body: message.body }, sound: "default" }, link: message.link || "/" });
  try {
    await Promise.all(
      devices.map(
        (d) =>
          new Promise<void>((resolve) => {
            const req = session.request({
              ":method": "POST",
              ":path": `/3/device/${d.token}`,
              authorization: `bearer ${bearer}`,
              "apns-topic": c.topic,
              "apns-push-type": "alert",
              "apns-priority": "10",
              "content-type": "application/json",
            });
            let status = 0;
            let body = "";
            req.setTimeout(10_000, () => req.close());
            req.on("response", (h) => (status = Number(h[":status"]) || 0));
            req.on("data", (chunk) => (body += chunk));
            req.on("end", async () => {
              // 410 — ilova o'chirilgan; 400 BadDeviceToken — token boshqa muhitniki yoki buzuq.
              if (status === 410 || (status === 400 && body.includes("BadDeviceToken"))) await DeviceToken.deleteOne({ _id: d._id }).catch(() => undefined);
              else if (status !== 200) console.error("apns send failed", status, body.slice(0, 200));
              resolve();
            });
            req.on("error", (error) => {
              console.error("apns send failed", error);
              resolve();
            });
            req.end(payload);
          }),
      ),
    );
  } finally {
    session.close();
  }
}
