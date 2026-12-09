import { ok } from "@/lib/api";
import { deviceTokenDeleteSchema, deviceTokenSchema } from "@/lib/validation";
import { parseBody, withUser } from "@/server/handler";
import { removeDeviceToken, saveDeviceToken } from "@/server/nativePush";

/** Mobil ilova: shu telefonni bildirishnomalarga ulash `{ token, platform }`. Hisob almashtirilsa — token yangi hisobga o'tadi. */
export const POST = withUser(null, async (user, request) => {
  const { token, platform } = await parseBody(request, deviceTokenSchema);
  await saveDeviceToken(user.id, token, platform);
  return ok(null, { status: 201 });
});

/** Mobil ilova: hisobdan chiqishda telefonni uzish `{ token }`. */
export const DELETE = withUser(null, async (user, request) => {
  await removeDeviceToken(user.id, (await parseBody(request, deviceTokenDeleteSchema)).token);
  return ok(null);
});
