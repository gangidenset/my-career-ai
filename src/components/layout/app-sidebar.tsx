"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut, Settings } from "lucide-react";
import { signOut } from "@/app/login/actions";
import { Brand } from "@/components/layout/brand";
import { isNavActive, NAV_ITEMS } from "@/components/layout/nav-items";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Props = {
  mode: "demo" | "authenticated";
  email: string | null;
};

/** PC用サイドバー（md以上で表示） */
export function AppSidebar({ mode, email }: Props) {
  const pathname = usePathname();

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r bg-background md:flex">
      <div className="flex h-16 items-center px-5">
        <Brand />
      </div>

      <nav aria-label="メインナビゲーション" className="flex-1 space-y-1 px-3 py-4">
        {NAV_ITEMS.map((item) => {
          const active = isNavActive(pathname, item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors",
                active
                  ? "bg-accent font-semibold text-accent-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <span
                className={cn(
                  "flex size-8 items-center justify-center rounded-md transition-colors",
                  item.primary
                    ? "bg-primary text-primary-foreground"
                    : active
                      ? "bg-background text-primary shadow-xs"
                      : "text-muted-foreground group-hover:text-foreground",
                )}
              >
                <Icon className="size-4" aria-hidden />
              </span>
              <span className="flex flex-col">
                <span>{item.label}</span>
                <span className="text-xs font-normal text-muted-foreground">
                  {item.description}
                </span>
              </span>
            </Link>
          );
        })}
      </nav>

      <div className="border-t p-4">
        {mode === "demo" ? (
          <div className="rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
            <p className="font-medium text-foreground">デモモード</p>
            <p className="mt-0.5">Supabase未設定のためログインなしで表示しています</p>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-xs text-muted-foreground" title={email ?? ""}>
              {email}
            </p>
            <div className="flex shrink-0 items-center">
              <Button variant="ghost" size="icon-sm" asChild>
                <Link href="/settings" aria-label="データ管理" title="データ管理">
                  <Settings />
                </Link>
              </Button>
              <form action={signOut}>
                <Button variant="ghost" size="icon-sm" type="submit" aria-label="ログアウト">
                  <LogOut />
                </Button>
              </form>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
