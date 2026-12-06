"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useT, type Key } from "@/lib/i18n";

const TABS: { href: string; label: Key; icon: string }[] = [
  { href: "/", label: "tabToday", icon: "☀️" },
  { href: "/calendar", label: "tabCalendar", icon: "📅" },
  { href: "/lists", label: "tabLists", icon: "📋" },
  { href: "/chores", label: "tabChores", icon: "🧹" },
  { href: "/settings", label: "tabFamily", icon: "🏡" },
];

export function TabBar() {
  const path = usePathname();
  const { t } = useT();
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-surface/95 backdrop-blur pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="mx-auto grid max-w-xl grid-cols-5">
        {TABS.map((tab) => {
          const active = tab.href === "/" ? path === "/" : path.startsWith(tab.href);
          return (
            <li key={tab.href}>
              <Link
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-semibold ${active ? "text-primary" : "text-muted"}`}
              >
                <span className="text-xl" aria-hidden>{tab.icon}</span>
                {t(tab.label)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
