"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Check, ListPlus, LoaderCircle, Sparkles } from "lucide-react";
import { ExternalAiDialog } from "@/components/ai/external-ai-steps";
import { Button } from "@/components/ui/button";
import { addSuggestionAsTask, getSuggestionPrompt, saveSuggestionAnswer } from "@/app/(app)/activity/actions";
import { daysBetween } from "@/lib/activity/dates";
import type { SuggestionSet } from "@/lib/data/activity-overview";
import { formatDate, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AiSuggestion } from "@/types/domain";

const PRIORITY_STYLE: Record<AiSuggestion["priority"], { label: string; className: string }> = {
  high: { label: "優先度 高", className: "bg-primary text-primary-foreground" },
  medium: { label: "優先度 中", className: "bg-secondary text-secondary-foreground" },
  low: { label: "優先度 低", className: "bg-muted text-muted-foreground" },
};

/** この日数より古い提案は、作り直しを促す */
const STALE_DAYS = 7;

function AddAsTaskButton({ suggestionId, added }: { suggestionId: string; added: boolean }) {
  const [done, setDone] = useState(added);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={pending || done}
        onClick={() =>
          startTransition(async () => {
            setError(null);
            const res = await addSuggestionAsTask(suggestionId);
            if (res.ok) setDone(true);
            else setError(res.error);
          })
        }
      >
        {pending ? <LoaderCircle className="animate-spin" /> : done ? <Check /> : <ListPlus />}
        {done ? "追加しました" : "タスクに追加"}
      </Button>
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function SuggestionGenerateButton({ hasSuggestions, enabled }: { hasSuggestions: boolean; enabled: boolean }) {
  const label = hasSuggestions ? "提案を更新" : "AIに次の行動を提案してもらう";
  if (!enabled) {
    return (
      <Button size="sm" variant="outline" disabled title="デモモードでは使えません">
        <Sparkles /> {label}
      </Button>
    );
  }
  return (
    <ExternalAiDialog
      title="AIによる次の行動提案"
      description="応募先・予定・タスク・最近の活動・準備状況（件数のみ）をもとに、次にやるべきことを提案してもらいます。氏名・連絡先・書類の本文は含めません。"
      loadPrompt={getSuggestionPrompt}
      onSave={saveSuggestionAnswer}
      saveLabel="提案を保存"
      trigger={
        <Button size="sm" variant={hasSuggestions ? "outline" : "default"}>
          <Sparkles /> {label}
        </Button>
      }
    />
  );
}

/** AIからの提案（優先度つき）。本人が「タスクに追加」を押したときだけタスクになる */
export function SuggestionList({
  suggestions,
  editable,
  today,
  taskTitles = [],
}: {
  suggestions: SuggestionSet | null;
  editable: boolean;
  today: string;
  /** 既にあるタスクの名前（追加済みの提案は「追加しました」と表示） */
  taskTitles?: string[];
}) {
  if (!suggestions || suggestions.items.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        まだ提案はありません。「AIに次の行動を提案してもらう」から、保存した情報をもとに優先順位つきの提案を作れます。
      </p>
    );
  }
  const stale = daysBetween(suggestions.basedOn, today) >= STALE_DAYS;
  return (
    <div className="space-y-3">
      <p className={cn("text-xs", stale ? "font-medium text-foreground" : "text-muted-foreground")}>
        {formatDateTime(suggestions.createdAt)}の提案
        {stale ? `（${daysBetween(suggestions.basedOn, today)}日前の提案です。状況が変わっていれば更新してください）` : ""}
      </p>
      <ol className="space-y-3" data-testid="suggestion-list">
        {suggestions.items.map((s) => (
          <li key={s.id} className="rounded-lg border p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-medium", PRIORITY_STYLE[s.priority].className)}>
                    {PRIORITY_STYLE[s.priority].label}
                  </span>
                  <p className="font-medium break-words">{s.title}</p>
                </div>
                <p className="mt-1.5 text-sm text-muted-foreground">{s.reason}</p>
                {s.dueDate || s.relatedCompany ? (
                  <p className="mt-1 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                    {s.dueDate ? <span>目安 {formatDate(s.dueDate)}まで</span> : null}
                    {s.relatedCompany && s.applicationId ? (
                      <Link href={`/jobs/${s.applicationId}`} className="text-primary hover:underline">
                        {s.relatedCompany}
                      </Link>
                    ) : s.relatedCompany ? (
                      <span>{s.relatedCompany}</span>
                    ) : null}
                  </p>
                ) : null}
              </div>
              {editable ? <AddAsTaskButton suggestionId={s.id} added={taskTitles.includes(s.title.trim())} /> : null}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
