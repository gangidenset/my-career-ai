"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, TrendingUp } from "lucide-react";
import { runCareerAnalysis } from "@/app/(app)/agent/actions";
import { Button } from "@/components/ui/button";

/** キャリア分析の実行ボタン（完了したら結果画面へ移動） */
export function RunAnalysisButton({ enabled, label = "キャリア分析を実行" }: { enabled: boolean; label?: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="space-y-2">
      <Button
        className="w-full"
        disabled={!enabled || pending}
        onClick={() =>
          startTransition(async () => {
            setError(null);
            const res = await runCareerAnalysis();
            if (res.ok && res.data) router.push(`/agent/analyses/${res.data.id}`);
            else if (!res.ok) setError(res.error);
          })
        }
      >
        {pending ? <LoaderCircle className="animate-spin" /> : <TrendingUp />}
        {pending ? "分析中…（1〜2分かかります）" : label}
      </Button>
      {error ? (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
