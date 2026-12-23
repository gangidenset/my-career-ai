"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Plus, Sparkles, X } from "lucide-react";
import { getReflectionPrompt, saveInterviewRecord, saveReflectionAnswer } from "@/app/(app)/jobs/interview-actions";
import { ExternalAiDialog } from "@/components/ai/external-ai-steps";
import { FormField } from "@/components/profile/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/action-result";
import { type AskedQuestion, INTERVIEW_LIMITS, INTERVIEW_RESULTS } from "@/lib/validation/interviews";

type Row = AskedQuestion & { key: number };
let nextKey = 0;
const toRow = (a: AskedQuestion): Row => ({ ...a, key: nextKey++ });

/** 面接後の記録：聞かれた質問と自分の回答・振り返りメモ・結果 */
export function InterviewRecordForm({
  interviewId,
  asked,
  reflection,
  result,
}: {
  interviewId: string;
  asked: AskedQuestion[];
  reflection: string | null;
  result: "pending" | "passed" | "failed" | null;
}) {
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>(() => (asked.length ? asked : [{ question: "", answer: "" }]).map(toRow));
  const [memo, setMemo] = useState(reflection ?? "");
  const [res, setRes] = useState<"pending" | "passed" | "failed">(result ?? "pending");
  const [saved, setSaved] = useState<ActionResult | null>(null);
  const [pending, startTransition] = useTransition();

  const update = (key: number, patch: Partial<AskedQuestion>) => setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  function save() {
    startTransition(async () => {
      const r = await saveInterviewRecord({
        interviewId,
        asked: rows.map(({ question, answer }) => ({ question, answer })),
        reflection: memo,
        result: res,
      });
      setSaved(r);
      if (r.ok) router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      <fieldset className="space-y-3">
        <legend className="mb-1 text-sm font-semibold text-navy">聞かれた質問と自分の回答</legend>
        <ol className="space-y-3" data-testid="asked-list">
          {rows.map((r, i) => (
            <li key={r.key} className="space-y-2 rounded-lg border p-3">
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">Q{i + 1}</span>
                <Input aria-label={`質問${i + 1}`} placeholder="聞かれた質問" maxLength={1000} value={r.question} onChange={(e) => update(r.key, { question: e.target.value })} />
                <Button type="button" variant="ghost" size="icon-sm" aria-label={`質問${i + 1}を削除`} onClick={() => setRows((prev) => prev.filter((x) => x.key !== r.key))}>
                  <X />
                </Button>
              </div>
              <Textarea aria-label={`回答${i + 1}`} placeholder="自分の回答（覚えている範囲で）" rows={2} maxLength={4000} value={r.answer} onChange={(e) => update(r.key, { answer: e.target.value })} />
            </li>
          ))}
        </ol>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={rows.length >= INTERVIEW_LIMITS.asked}
          onClick={() => setRows((prev) => [...prev, toRow({ question: "", answer: "" })])}
        >
          <Plus /> 質問を追加
        </Button>
      </fieldset>
      <FormField id="reflection" label="振り返りメモ" hint="手応え・うまく答えられなかった点・面接官の反応・逆質問で分かったことなど">
        <Textarea id="reflection" rows={5} maxLength={INTERVIEW_LIMITS.reflection} value={memo} onChange={(e) => setMemo(e.target.value)} />
      </FormField>
      <FormField id="result" label="結果">
        <NativeSelect id="result" value={res} onChange={(e) => setRes(e.target.value as typeof res)} className="w-full">
          {INTERVIEW_RESULTS.map((r) => (
            <NativeSelectOption key={r.value} value={r.value}>
              {r.label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </FormField>
      <div className="flex flex-wrap items-center justify-end gap-3">
        {saved ? (
          <span role={saved.ok ? "status" : "alert"} className={saved.ok ? "text-sm text-primary" : "text-sm text-destructive"}>
            {saved.ok ? saved.message : saved.error}
          </span>
        ) : null}
        <Button type="button" onClick={save} disabled={pending}>
          {pending ? <LoaderCircle className="animate-spin" /> : null}
          記録を保存
        </Button>
        <ExternalAiDialog
          title="AIで振り返り"
          description="保存した記録をもとに、良かった点・改善点・次の準備をまとめます。"
          loadPrompt={() => getReflectionPrompt(interviewId)}
          answerHint="AIが出力したJSONを貼り付けてください。"
          saveLabel="振り返りを保存"
          onSave={async (answer) => {
            const r = await saveReflectionAnswer(interviewId, answer);
            if (r.ok) router.refresh();
            return r;
          }}
          trigger={
            <Button type="button" variant="outline">
              <Sparkles /> AIで振り返り
            </Button>
          }
        />
      </div>
    </div>
  );
}
