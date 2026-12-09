import { fail, ok } from "@/lib/api";
import { forgetAccount, getSessionUser, listAccounts, MAX_ACCOUNTS } from "@/lib/auth/session";

/** Shu brauzerdagi saqlangan hisoblar (hisoblar orasida almashish uchun). */
export async function GET() {
  if (!(await getSessionUser())) return fail("UNAUTHORIZED");
  return ok({ items: await listAccounts({ clean: true }), max: MAX_ACCOUNTS });
}

/** Saqlangan hisobni shu brauzerdan olib tashlash: ?key= */
export async function DELETE(request: Request) {
  if (!(await getSessionUser())) return fail("UNAUTHORIZED");
  const key = new URL(request.url).searchParams.get("key") ?? "";
  if (!/^[a-f0-9]{24}(\.[a-f0-9]{24})?$/.test(key)) return fail("INVALID_INPUT");
  await forgetAccount(key);
  return ok({ items: await listAccounts() });
}
