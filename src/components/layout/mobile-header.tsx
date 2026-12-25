import Link from "next/link";
import { LogOut, Settings } from "lucide-react";
import { signOut } from "@/app/login/actions";
import { Brand } from "@/components/layout/brand";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

/** スマートフォン用ヘッダー（md未満で表示） */
export function MobileHeader({ mode }: { mode: "demo" | "authenticated" }) {
  return (
    <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b bg-background/95 px-4 backdrop-blur md:hidden">
      <Brand />
      {mode === "demo" ? (
        <Badge variant="secondary">デモモード</Badge>
      ) : (
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon-sm" asChild>
            <Link href="/settings" aria-label="データ管理">
              <Settings />
            </Link>
          </Button>
          <form action={signOut}>
            <Button variant="ghost" size="icon-sm" type="submit" aria-label="ログアウト">
              <LogOut />
            </Button>
          </form>
        </div>
      )}
    </header>
  );
}
