"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/activity/tasks", label: "タスク" },
  { href: "/activity/schedule", label: "スケジュール" },
  { href: "/activity/report", label: "活動レポート" },
];

/** 活動管理の画面切り替え */
export function ActivityNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="活動管理" className="inline-flex rounded-lg bg-muted p-[3px]">
      {LINKS.map((l) => {
        const active = pathname === l.href;
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "rounded-md px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors",
              active ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
