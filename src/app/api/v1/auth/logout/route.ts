import { ok, readJson } from "@/lib/api";
import { endSession, listAccounts, switchAccount } from "@/lib/auth/session";

/**
 * Joriy hisobdan chiqish. { all: true } — shu brauzerdagi barcha hisoblardan chiqish.
 * Boshqa saqlangan hisob qolsa — o'shanga o'tiladi ({ switched: true }), aks holda kirish sahifasiga.
 */
export async function POST(request: Request) {
  const body = (await readJson(request).catch(() => null)) as { all?: unknown } | null;
  const all = body?.all === true;
  await endSession({ all });
  if (!all) {
    const next = (await listAccounts({ clean: true }))[0];
    if (next && (await switchAccount(next.key))) return ok({ switched: true });
  }
  return ok({ switched: false });
}
