import { clientIp, fail, ok, readJson } from "@/lib/api";
import { connectDb } from "@/lib/db";
import { hit } from "@/lib/rateLimit";
import { fieldErrors, phoneVerifyRequestSchema } from "@/lib/validation";
import { Staff } from "@/models/Staff";
import { User } from "@/models/User";
import { phoneVerificationState, startPhoneVerification } from "@/server/phoneVerify";
import { botUsername } from "@/server/telegram";

/**
 * Ro'yxatdan o'tishda telefonni Telegram orqali tasdiqlash: `{ phone }` → `{ nonce, url }`.
 * url — botni "/start reg_<nonce>" bilan ochadi; foydalanuvchi o'z kontaktini yuborgach holat "verified" bo'ladi.
 * Cheklov: bitta raqamga 15 daqiqada 5 ta, bitta IP dan soatiga 20 ta.
 */
export async function POST(request: Request) {
  const parsed = phoneVerifyRequestSchema.safeParse(await readJson(request));
  if (!parsed.success) return fail("INVALID_INPUT", fieldErrors(parsed.error));
  const { phone } = parsed.data;
  try {
    const bot = await botUsername();
    if (!bot) return fail("TELEGRAM_DISABLED");
    await connectDb();
    const [phoneOk, ipOk] = await Promise.all([hit(`tgverify:phone:${phone}`, 5, 15 * 60 * 1000), hit(`tgverify:ip:${clientIp(request)}`, 20, 60 * 60 * 1000)]);
    if (!phoneOk || !ipOk) return fail("TOO_MANY_ATTEMPTS");
    if ((await User.exists({ phone })) || (await Staff.exists({ phone }))) return fail("PHONE_TAKEN", { phone: "PHONE_TAKEN" });
    const nonce = await startPhoneVerification(phone);
    return ok({ nonce, url: `https://t.me/${bot}?start=reg_${nonce}` });
  } catch (error) {
    console.error("telegram verify failed", error);
    return fail("SERVER_ERROR");
  }
}

/** Holat: `?nonce=` → `{ state: "pending" | "verified" | "expired" }` (sahifa shu bilan kutadi). */
export async function GET(request: Request) {
  const nonce = new URL(request.url).searchParams.get("nonce") ?? "";
  if (!/^[A-Za-z0-9_-]{20,60}$/.test(nonce)) return fail("INVALID_INPUT");
  try {
    return ok({ state: await phoneVerificationState(nonce) });
  } catch (error) {
    console.error("telegram verify state failed", error);
    return fail("SERVER_ERROR");
  }
}
