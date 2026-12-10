import {
  Apple,
  BadgeCheck,
  Ban,
  BrickWall,
  Building2,
  ChartColumn,
  ClipboardList,
  Cpu,
  Crown,
  CupSoda,
  FileSpreadsheet,
  FlaskConical,
  Heart,
  Home,
  LayoutDashboard,
  LayoutGrid,
  LifeBuoy,
  ListChecks,
  MessageSquare,
  Package,
  PackagePlus,
  ScrollText,
  Shapes,
  ShoppingCart,
  SprayCan,
  Store,
  Users,
  Wallet,
  Warehouse,
  type LucideIcon,
} from "lucide-react";
import type { Dictionary } from "@/i18n/dictionaries/uz";
import type { Role } from "@/lib/auth/token";
import type { CategoryCode } from "@/lib/catalog";

/** Ichki sahifaga havola (sidebar bandining ichida). */
export type NavLink = { href: string; Icon: LucideIcon; label: (t: Dictionary) => string };
export type NavItem = { href: string; label: keyof Dictionary["nav"]; Icon: LucideIcon };

export const CATEGORY_ICONS: Record<CategoryCode, LucideIcon> = { food: Apple, drinks: CupSoda, household: SprayCan, construction: BrickWall, electronics: Cpu, other: Shapes };

/** Sidebar bandi: belgi, nom, raqamli belgi (savat/chat/buyurtmalar) va ochiladigan ichki sahifalar. */
export type SideItem = { href: string; Icon: LucideIcon; label: (t: Dictionary) => string; badge?: "cart" | "chats" | "orders" | "tickets" | "planRequests"; children?: NavLink[]; exact?: boolean };
export type SideGroup = { title: (t: Dictionary) => string; items: SideItem[] };

/**
 * Sidebar: barcha bo'limlar guruhlarga ajratilgan — foydalanuvchi platformaning hamma imkoniyatini bir joyda ko'radi.
 */
export const sidebarNav: Record<Role, SideGroup[]> = {
  seller: [
    {
      title: (t) => t.navMenu.groupMain,
      items: [
        { href: "/dashboard", Icon: LayoutDashboard, label: (t) => t.nav.dashboard, children: [
            { href: "/dashboard?days=7", Icon: ChartColumn, label: (t) => t.navMenu.days7 },
            { href: "/dashboard?days=30", Icon: ChartColumn, label: (t) => t.navMenu.days30 },
            { href: "/dashboard?days=90", Icon: ChartColumn, label: (t) => t.navMenu.days90 },
          ],
        },
        { href: "/analytics", Icon: ChartColumn, label: (t) => t.navMenu.analytics },
        { href: "/orders", Icon: ClipboardList, label: (t) => t.nav.orders, badge: "orders" }, // holat filtrlari buyurtmalar sahifasida
        { href: "/products", Icon: Package, label: (t) => t.nav.products, children: [
            { href: "/products", Icon: Package, label: (t) => t.navMenu.allProducts },
            { href: "/products/new", Icon: PackagePlus, label: (t) => t.products.add },
            { href: "/products/import", Icon: FileSpreadsheet, label: (t) => t.products.importButton },
          ],
        },
      ],
    },
    {
      title: (t) => t.navMenu.groupClients,
      items: [
        { href: "/partners", Icon: Users, label: (t) => t.nav.clients },
        { href: "/debts", Icon: Wallet, label: (t) => t.header.debts },
        { href: "/billing", Icon: Crown, label: (t) => t.plans.title },
      ],
    },
    {
      title: (t) => t.navMenu.groupMarket,
      items: [
        { href: "/catalog", Icon: LayoutGrid, label: (t) => t.nav.catalog },
        { href: "/chat", Icon: MessageSquare, label: (t) => t.nav.chat, badge: "chats" },
      ],
    },
  ],
  buyer: [
    {
      title: (t) => t.navMenu.groupMain,
      items: [
        { href: "/", Icon: Home, label: (t) => t.nav.dashboard },
        // Kamroq ishlatiladigan sahifalar menyuni cho'zmasligi uchun tegishli bo'lim ichida (▾).
        { href: "/catalog", Icon: LayoutGrid, label: (t) => t.nav.catalog, children: [{ href: "/favorites", Icon: Heart, label: (t) => t.favorites.title }] },
        { href: "/cart", Icon: ShoppingCart, label: (t) => t.nav.cart, badge: "cart" },
        {
          href: "/orders",
          Icon: ClipboardList,
          label: (t) => t.nav.orders,
          badge: "orders",
          children: [
            { href: "/lists", Icon: ListChecks, label: (t) => t.navMenu.lists },
            { href: "/analytics", Icon: ChartColumn, label: (t) => t.navMenu.spending },
          ],
        },
      ],
    },
    {
      title: (t) => t.navMenu.groupStock,
      items: [
        { href: "/stock", Icon: Warehouse, label: (t) => t.nav.stock },
        { href: "/debts", Icon: Wallet, label: (t) => t.header.debts },
      ],
    },
    {
      title: (t) => t.navMenu.groupContact,
      items: [
        { href: "/partners", Icon: Users, label: (t) => t.nav.partners },
        { href: "/chat", Icon: MessageSquare, label: (t) => t.nav.chat, badge: "chats" },
      ],
    },
  ],
};

/** Telefondagi pastki tablar — 4 ta. */
export const mobileTabs: Record<Role, NavItem[]> = {
  buyer: [
    { href: "/catalog", label: "catalog", Icon: LayoutGrid },
    { href: "/orders", label: "orders", Icon: ClipboardList },
    { href: "/cart", label: "cart", Icon: ShoppingCart },
    { href: "/chat", label: "chat", Icon: MessageSquare },
  ],
  seller: [
    { href: "/dashboard", label: "dashboard", Icon: LayoutDashboard },
    { href: "/products", label: "products", Icon: Package },
    { href: "/orders", label: "orders", Icon: ClipboardList },
    { href: "/chat", label: "chat", Icon: MessageSquare },
  ],
};

export const homePath: Record<Role, string> = { buyer: "/catalog", seller: "/dashboard" };

/** Administrator menyusi: faqat boshqaruv (admin savdo qilmaydi). */
export const adminNav: SideGroup[] = [
  {
    title: (t) => t.adminNav.group,
    items: [
      { href: "/admin", Icon: LayoutDashboard, label: (t) => t.adminNav.overview, exact: true },
      {
        href: "/admin/users",
        Icon: Users,
        label: (t) => t.adminNav.users,
        children: [
          { href: "/admin/users?role=seller", Icon: Building2, label: (t) => t.admin.sellers },
          { href: "/admin/users?role=buyer", Icon: Store, label: (t) => t.admin.buyers },
          { href: "/admin/users?status=pending", Icon: BadgeCheck, label: (t) => t.admin.pending },
          { href: "/admin/users?status=blocked", Icon: Ban, label: (t) => t.admin.blocked },
        ],
      },
      { href: "/admin/products", Icon: Package, label: (t) => t.adminNav.products },
      { href: "/admin/orders", Icon: ClipboardList, label: (t) => t.adminNav.orders },
      { href: "/admin/billing", Icon: Wallet, label: (t) => t.adminNav.billing, badge: "planRequests" },
      { href: "/admin/tickets", Icon: LifeBuoy, label: (t) => t.adminNav.tickets, badge: "tickets" },
      { href: "/admin/audit", Icon: ScrollText, label: (t) => t.adminNav.audit },
      { href: "/admin/demo", Icon: FlaskConical, label: (t) => t.adminNav.demo },
    ],
  },
];

/** Telefondagi pastki panel — administrator uchun. */
export const adminTabs: { href: string; Icon: LucideIcon; label: (t: Dictionary) => string; badge?: "tickets" | "planRequests" }[] = [
  { href: "/admin", Icon: LayoutDashboard, label: (t) => t.adminNav.overview },
  { href: "/admin/users", Icon: Users, label: (t) => t.adminNav.users },
  { href: "/admin/tickets", Icon: LifeBuoy, label: (t) => t.adminNav.tickets, badge: "tickets" },
  { href: "/admin/audit", Icon: ScrollText, label: (t) => t.adminNav.audit },
];
