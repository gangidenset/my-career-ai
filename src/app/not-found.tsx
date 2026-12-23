import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-4 text-center">
      <p className="text-sm font-semibold text-primary">404</p>
      <h1 className="text-xl font-bold text-navy">ページが見つかりません</h1>
      <Button asChild variant="outline">
        <Link href="/">ホームへ戻る</Link>
      </Button>
    </div>
  );
}
