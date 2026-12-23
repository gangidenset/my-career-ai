"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  // エラー詳細（個人情報を含む可能性がある）は画面に表示しない
  return (
    <div className="flex flex-col items-center justify-center gap-4 py-20 text-center">
      <h1 className="text-lg font-bold text-navy">問題が発生しました</h1>
      <p className="text-sm text-muted-foreground">時間をおいて再度お試しください。</p>
      <Button onClick={() => retry()}>再試行</Button>
    </div>
  );
}
