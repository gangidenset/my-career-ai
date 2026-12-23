import { AppSidebar } from "@/components/layout/app-sidebar";
import { BottomNav } from "@/components/layout/bottom-nav";
import { MobileHeader } from "@/components/layout/mobile-header";
import { requireSession } from "@/lib/auth";

/** ログイン後の共通レイアウト（PC：サイドバー／スマホ：ヘッダー＋ボトムナビ） */
export default async function AppLayout({ children }: LayoutProps<"/">) {
  const session = await requireSession();
  const email = session.mode === "authenticated" ? session.user.email : null;

  return (
    <div className="min-h-dvh">
      <AppSidebar mode={session.mode} email={email} />
      <MobileHeader mode={session.mode} />
      <main className="pb-24 md:pb-0 md:pl-64">
        <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 md:py-8 lg:px-8">
          {children}
        </div>
      </main>
      <BottomNav />
    </div>
  );
}
