"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Sparkles } from "lucide-react";
import { getQuestionsPrompt, saveMyAnswer, saveQuestionsAnswer } from "@/app/(app)/jobs/interview-actions";
import { ExternalAiDialog } from "@/components/ai/external-ai-steps";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/action-result";
import type { PrepQuestion } from "@/lib/validation/interviews";

export function QuestionsDialog({ interviewId, hasQuestions }: { interviewId: string; hasQuestions: boolean }) {
  const router = useRouter();
  return (
    <ExternalAiDialog
      title="想定質問と回答例を作成"
      description={`プロフィール・求人・企業研究・これまでの面接の記録をもとに作成します。${hasQuestions ? "今の想定質問は新しい内容に置き換わります（同じ質問への自分の回答は引き継ぎ、以前の質問は履歴に残ります）。" : ""}`}
      loadPrompt={() => getQuestionsPrompt(interviewId)}
      answerHint="AIが出力したJSONを貼り付けてください。"
      saveLabel="想定質問を保存"
      onSave={async (answer) => {
        const res = await saveQuestionsAnswer(interviewId, answer);
        if (res.ok) router.refresh();
        return res;
      }}
      trigger={
        <Button size="sm">
          <Sparkles /> {hasQuestions ? "作り直す" : "AIで想定質問を作成"}
        </Button>
      }
    />
  );
}

function QuestionItem({ interviewId, q, n }: { interviewId: string; q: PrepQuestion; n: number }) {
  const [answer, setAnswer] = useState(q.myAnswer);
  const [result, setResult] = useState<ActionResult | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <li>
      <details className="rounded-lg border px-4 py-3">
        <summary className="cursor-pointer text-sm">
          <span className="mr-2 text-muted-foreground">Q{n}</span>
          <span className="font-medium">{q.question}</span>
          {q.category ? (
            <Badge variant="outline" className="ml-2">
              {q.category}
            </Badge>
          ) : null}
          {q.myAnswer ? (
            <Badge variant="secondary" className="ml-2">
              回答済み
            </Badge>
          ) : null}
        </summary>
        <div className="mt-3 space-y-3 text-sm">
          {q.intent ? <p className="text-muted-foreground">質問の意図：{q.intent}</p> : null}
          {q.answerExample ? (
            <div>
              <p className="mb-1 text-xs font-semibold text-navy">回答例</p>
              <p className="rounded-md bg-muted/40 p-3 leading-relaxed whitespace-pre-wrap">{q.answerExample}</p>
            </div>
          ) : null}
          {q.tips ? <p className="text-xs text-muted-foreground">ポイント：{q.tips}</p> : null}
          <div className="space-y-2">
            <label htmlFor={`my-answer-${q.id}`} className="text-xs font-semibold text-navy">
              自分の回答
            </label>
            <Textarea id={`my-answer-${q.id}`} rows={4} maxLength={4000} value={answer} onChange={(e) => setAnswer(e.target.value)} />
            <div className="flex items-center justify-end gap-3">
              {result ? (
                <span role={result.ok ? "status" : "alert"} className={result.ok ? "text-xs text-primary" : "text-xs text-destructive"}>
                  {result.ok ? result.message : result.error}
                </span>
              ) : null}
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={pending || answer === q.myAnswer}
                onClick={() => startTransition(async () => setResult(await saveMyAnswer({ interviewId, questionId: q.id, myAnswer: answer })))}
              >
                {pending ? <LoaderCircle className="animate-spin" /> : null}
                回答を保存
              </Button>
            </div>
          </div>
        </div>
      </details>
    </li>
  );
}

export function PrepQuestionList({ interviewId, questions }: { interviewId: string; questions: PrepQuestion[] }) {
  if (questions.length === 0) {
    return <p className="text-sm text-muted-foreground">まだ想定質問はありません。「AIで想定質問を作成」から作成できます。</p>;
  }
  return (
    <ol className="space-y-2" data-testid="prep-questions">
      {questions.map((q, i) => (
        <QuestionItem key={q.id} interviewId={interviewId} q={q} n={i + 1} />
      ))}
    </ol>
  );
}
