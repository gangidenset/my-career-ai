"use client";

import { useActionState } from "react";
import { LoaderCircle, Star } from "lucide-react";
import { saveAnalysisFeedback } from "@/app/(app)/agent/actions";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { initialActionState } from "@/lib/action-result";

/** 分析結果への評価・修正コメント（次回以降の分析・相談でAIが参照する） */
export function AnalysisFeedback({
  analysisId,
  rating,
  feedback,
}: {
  analysisId: string;
  rating: number | null;
  feedback: string | null;
}) {
  const [state, action, pending] = useActionState(saveAnalysisFeedback, initialActionState);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="id" value={analysisId} />
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">この分析の評価</legend>
        <div className="flex flex-wrap gap-2">
          {[1, 2, 3, 4, 5].map((n) => (
            <label
              key={n}
              className="flex cursor-pointer items-center gap-1 rounded-full border px-3 py-1 text-sm has-checked:border-primary has-checked:bg-accent has-checked:text-accent-foreground"
            >
              <input type="radio" name="rating" value={n} defaultChecked={rating === n} className="sr-only" />
              <Star className="size-3.5" aria-hidden />
              {n}
            </label>
          ))}
          <label className="flex cursor-pointer items-center rounded-full border px-3 py-1 text-sm text-muted-foreground has-checked:border-primary has-checked:bg-accent">
            <input type="radio" name="rating" value="" defaultChecked={rating === null} className="sr-only" />
            未評価
          </label>
        </div>
      </fieldset>
      <div className="space-y-1.5">
        <Label htmlFor="feedback">修正・コメント</Label>
        <Textarea
          id="feedback"
          name="feedback"
          rows={4}
          maxLength={2000}
          defaultValue={feedback ?? ""}
          placeholder="例：マネジメント経験は2名ではなく5名です。地方勤務は希望しません。"
        />
        <p className="text-xs text-muted-foreground">ここに書いた内容は、次回以降のキャリア分析とAI相談で参照されます。</p>
      </div>
      {state.ok === false ? (
        <p role="alert" className="text-sm text-destructive">
          {state.fieldErrors?.feedback ?? state.error}
        </p>
      ) : state.message ? (
        <p role="status" className="text-sm text-muted-foreground">
          {state.message}
        </p>
      ) : null}
      <Button type="submit" disabled={pending}>
        {pending ? <LoaderCircle className="animate-spin" /> : null}
        評価を保存
      </Button>
    </form>
  );
}
