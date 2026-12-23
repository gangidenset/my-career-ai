"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, TrendingUp } from "lucide-react";
import { getCareerAnalysisPrompt, runCareerAnalysis, saveCareerAnalysisAnswer } from "@/app/(app)/agent/actions";
import { ExternalAiDialog } from "@/components/ai/external-ai-steps";
import { Button } from "@/components/ui/button";

/**
 * キャリア分析の実行ボタン（完了したら結果画面へ移動）。
 * prompt：プロンプトを任意のAIに貼り付け、回答（JSON）を貼り戻す / api：アプリから Claude API を呼ぶ
 */
export function RunAnalysisButton({
  enabled,
  channel,
  label = "キャリア分析を実行",
}: {
  enabled: boolean;
  channel: "prompt" | "api";
  label?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  if (channel === "prompt") {
    return (
      <ExternalAiDialog
        title="キャリア分析"
        description="職歴・スキル・希望条件・前回の分析へのコメントを含むプロンプトを作成します。AIの回答（JSON）を貼り付けると、分析結果として保存します。"
        loadPrompt={getCareerAnalysisPrompt}
        answerHint="AIが出力したJSONを貼り付けてください（```json で囲まれていても構いません）。形式が違う場合は、どの項目が問題か表示します。"
        saveLabel="分析結果を保存"
        onSave={async (answer) => {
          const res = await saveCareerAnalysisAnswer(answer);
          if (res.ok && res.data) router.push(`/agent/analyses/${res.data.id}`);
          return res;
        }}
        trigger={
          <Button className="w-full" disabled={!enabled}>
            <TrendingUp /> {label}
          </Button>
        }
      />
    );
  }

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
