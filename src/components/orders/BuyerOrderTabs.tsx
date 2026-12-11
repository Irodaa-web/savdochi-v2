import clsx from "clsx";
import { ChartColumn, ClipboardList, ListChecks } from "lucide-react";
import Link from "next/link";
import type { Dictionary } from "@/i18n/dictionaries/uz";

const TABS = [
  { key: "orders", href: "/orders", Icon: ClipboardList },
  { key: "lists", href: "/lists", Icon: ListChecks },
  { key: "spending", href: "/analytics", Icon: ChartColumn },
] as const;

/** Do'kon: Buyurtmalar bo'limi ichidagi sahifalar — buyurtmalar, doimiy ro'yxatlar va xarajatlar tahlili. */
export function BuyerOrderTabs({ current, t }: { current: (typeof TABS)[number]["key"]; t: Dictionary }) {
  const label = { orders: t.nav.orders, lists: t.navMenu.lists, spending: t.navMenu.spending };
  return (
    <nav aria-label={t.nav.orders} className="-mb-1 flex gap-0.5 overflow-x-auto border-b border-line sm:gap-1">
      {TABS.map(({ key, href, Icon }) => (
        <Link
          key={key}
          href={href}
          aria-current={key === current ? "page" : undefined}
          className={clsx(
            "-mb-px inline-flex h-11 shrink-0 items-center gap-2 border-b-2 px-2 text-[13px] font-semibold transition-colors sm:px-3 sm:text-[14px]",
            key === current ? "border-accent text-accent" : "border-transparent text-muted hover:text-text",
          )}
        >
          <Icon size={16} className="hidden sm:block" aria-hidden />
          {label[key]}
        </Link>
      ))}
    </nav>
  );
}
