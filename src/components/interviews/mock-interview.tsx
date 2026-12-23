"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, LoaderCircle, Mic, Sparkles } from "lucide-react";
import { getMockEvaluationPrompt, saveMockEvaluation } from "@/app/(app)/jobs/interview-actions";
import { ExternalAiSteps } from "@/components/ai/external-ai-steps";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { PrepQuestion } from "@/lib/validation/interviews";

/**
 * 模擬面接：想定質問に1問ずつ答え、最後にAIに評価してもらう。
 * 回答は評価を保存するときに一緒に記録する（途中でやめた場合は保存しない）。
 */
export function MockInterview({ interviewId, questions }: { interviewId: string; questions: PrepQuestion[] }) {
  const router = useRouter();
  const [started, setStarted] = useState(false);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<string[]>([]);
  const [prompt, setPrompt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (questions.length === 0) {
    return <p className="text-sm text-muted-foreground">想定質問を作成すると、模擬面接ができます。</p>;
  }

  const payload = () => ({
    interviewId,
    answers: questions.map((q, i) => ({ question: q.question, answer: (answers[i] ?? "").trim() })),
  });
  const answeredCount = answers.filter((a) => a?.trim()).length;

  function reset() {
    setStarted(false);
    setIndex(0);
    setAnswers([]);
    setPrompt(null);
    setError(null);
  }

  if (!started) {
    return (
      <div className="space-y-3 text-sm">
        <p className="text-muted-foreground">
          想定質問（{questions.length}問）に面接のつもりで1問ずつ答え、最後にAIが評価・改善ポイントを示します。答えにくい質問は飛ばせます。
        </p>
        <Button type="button" onClick={() => setStarted(true)}>
          <Mic /> 模擬面接を始める
        </Button>
      </div>
    );
  }

  if (prompt) {
    return (
      <ExternalAiSteps
        prompt={prompt}
        answerHint="AIが出力した評価（JSON）を貼り付けてください。回答と評価を面接対策の履歴に保存します。"
        saveLabel="評価を保存"
        onCancel={() => setPrompt(null)}
        onSave={async (answer) => {
          const res = await saveMockEvaluation(payload(), answer);
          if (res.ok) {
            reset();
            router.refresh();
          }
          return res;
        }}
      />
    );
  }

  const q = questions[index];
  return (
    <div className="space-y-4" data-testid="mock-interview">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>
          質問 {index + 1} / {questions.length}
        </span>
        <span>回答済み {answeredCount}問</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
        <div className="h-full bg-primary transition-all" style={{ width: `${((index + 1) / questions.length) * 100}%` }} />
      </div>
      <p className="rounded-lg bg-accent/60 p-4 font-medium" id="mock-question">
        {q.question}
      </p>
      <Textarea
        aria-labelledby="mock-question"
        rows={6}
        maxLength={4000}
        placeholder="面接で話すつもりで回答を書いてください"
        value={answers[index] ?? ""}
        onChange={(e) =>
          setAnswers((prev) => {
            const next = [...prev];
            next[index] = e.target.value;
            return next;
          })
        }
      />
      {error ? (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={reset}>
          中止
        </Button>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" disabled={index === 0} onClick={() => setIndex((i) => i - 1)}>
            <ChevronLeft /> 前へ
          </Button>
          {index < questions.length - 1 ? (
            <Button type="button" size="sm" onClick={() => setIndex((i) => i + 1)}>
              次へ <ChevronRight />
            </Button>
          ) : null}
          <Button
            type="button"
            size="sm"
            variant={index < questions.length - 1 ? "outline" : "default"}
            disabled={pending || answeredCount === 0}
            onClick={() =>
              startTransition(async () => {
                setError(null);
                const res = await getMockEvaluationPrompt(payload());
                if (res.ok && res.data) setPrompt(res.data.prompt);
                else setError(res.ok ? "プロンプトを作成できませんでした" : res.error);
              })
            }
          >
            {pending ? <LoaderCircle className="animate-spin" /> : <Sparkles />}
            終了してAIに評価してもらう
          </Button>
        </div>
      </div>
    </div>
  );
}
