import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifyToken } from "@/lib/auth/token";
import { staffHome, staffPageAllowed } from "@/lib/staff";

/**
 * Ilova kabi: kirmagan foydalanuvchi faqat landing (/welcome), kirish va ro'yxatdan o'tish sahifalarini ko'radi.
 * Bu yerda faqat token imzosi tekshiriladi; bloklangan hisob va hokazo
 * sahifa ichida getSessionUser() orqali tekshiriladi.
 */
const AUTH_PAGES = ["/login", "/register", "/forgot"];
/** Kirmaganlar uchun ochiq sahifa (landing). */
const PUBLIC_PAGES = ["/welcome"];
/** Hamma uchun ochiq (kirgan va kirmagan): ommaviy oferta va maxfiylik siyosati. */
// /reset-password ham shu yerda: Telegram havolasi saytga allaqachon kirilgan (masalan, demo) brauzerda
// ochilsa ham yangi parol formasi ko'rinsin — saqlangach sessiya yangi hisobga almashadi.
const OPEN_PAGES = ["/terms", "/privacy", "/reset-password"];

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (OPEN_PAGES.includes(pathname)) return NextResponse.next();
  const session = await verifyToken(request.cookies.get(SESSION_COOKIE)?.value);
  const isAuthPage = AUTH_PAGES.includes(pathname) || PUBLIC_PAGES.includes(pathname);

  if (!session && pathname === "/") return NextResponse.rewrite(new URL("/welcome", request.url));
  if (!session && !isAuthPage) {
    const url = new URL("/login", request.url);
    if (pathname !== "/") url.searchParams.set("next", pathname + search);
    return NextResponse.redirect(url);
  }
  // Kirgan foydalanuvchi yana bir hisob qo'shmoqda (?add=1) — kirish/ro'yxatdan o'tish ochiq qoladi.
  const adding = request.nextUrl.searchParams.get("add") === "1" && (pathname === "/login" || pathname === "/register");
  if (session && isAuthPage && !adding) {
    return NextResponse.redirect(new URL("/", request.url));
  }
  // Kompaniya xodimi: roliga ochiq bo'lmagan sahifa — o'z bosh sahifasiga. Bosh sahifa ham shu yerga.
  // (Rol tokenda; rol o'zgarsa xodim sessiyasi bekor qilinadi. API alohida, bazadagi rol bo'yicha tekshiriladi.)
  if (session?.sr) {
    const home = staffHome[session.sr];
    if (pathname !== home && (pathname === "/" || !staffPageAllowed(session.sr, pathname))) return NextResponse.redirect(new URL(home, request.url));
  }
  // Joriy yo'l sahifalar uchun (masalan, administratorni faqat admin bo'limlarida ushlab turish — (app)/layout).
  const headers = new Headers(request.headers);
  headers.set("x-pathname", pathname);
  return NextResponse.next({ request: { headers } });
}

export const config = {
  // API, Next ichki fayllari va statik fayllardan tashqari hamma sahifalar.
  matcher: ["/((?!api/|_next/|\\.well-known/|favicon.ico|icon|apple-icon|manifest.webmanifest|sw\\.js|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)"],
};
