import { fail, ok, readJson } from "@/lib/api";
import { switchAccount } from "@/lib/auth/session";

/** Saqlangan hisobga o'tish: { key }. Hisob yaroqsiz bo'lib qolgan bo'lsa (bloklangan, paroli o'zgargan) — qayta kirish kerak. */
export async function POST(request: Request) {
  const body = (await readJson(request)) as { key?: unknown } | null;
  const key = typeof body?.key === "string" ? body.key : "";
  if (!/^[a-f0-9]{24}(\.[a-f0-9]{24})?$/.test(key)) return fail("INVALID_INPUT");
  return (await switchAccount(key)) ? ok(null) : fail("UNAUTHORIZED");
}
