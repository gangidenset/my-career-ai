"use client";

import { type ReactNode, useRef, useState, useTransition } from "react";
import { Check, ClipboardCopy, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/action-result";

/** 貼り付ける回答の最大文字数（サーバー側と同じ値） */
const MAX_PASTE_LENGTH = 60000;

/** クリップボードにコピー（使えない環境では選択状態にして手動コピーしてもらう） */
async function copyText(text: string, fallback: HTMLTextAreaElement | null): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    fallback?.focus();
    fallback?.select();
    return false;
  }
}

/**
 * 任意のAIを使う手順：①プロンプトをコピーしてAIに貼り付ける → ②AIの回答を貼り付けて保存。
 * アプリからAIへは何も送信しない。
 */
export function ExternalAiSteps({
  prompt,
  answerLabel = "AIの回答",
  answerHint,
  saveLabel = "回答を保存",
  onSave,
  onCancel,
}: {
  prompt: string;
  answerLabel?: string;
  answerHint?: ReactNode;
  saveLabel?: string;
  onSave: (answer: string) => Promise<ActionResult<unknown>>;
  onCancel?: () => void;
}) {
  const [answer, setAnswer] = useState("");
  const [copied, setCopied] = useState<"ok" | "manual" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const promptRef = useRef<HTMLTextAreaElement>(null);

  function save() {
    setError(null);
    startTransition(async () => {
      const res = await onSave(answer);
      if (!res.ok) setError(res.error);
    });
  }

  return (
    <div className="space-y-4" data-testid="external-ai-steps">
      <section className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">
            <span className="mr-1.5 inline-flex size-5 items-center justify-center rounded-full bg-primary text-[11px] text-primary-foreground">1</span>
            プロンプトをコピーして、お使いのAIに貼り付けます
          </h3>
          <Button
            type="button"
            size="sm"
            onClick={async () => setCopied((await copyText(prompt, promptRef.current)) ? "ok" : "manual")}
          >
            {copied === "ok" ? <Check /> : <ClipboardCopy />}
            {copied === "ok" ? "コピーしました" : "プロンプトをコピー"}
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          ChatGPT・Gemini・Claude など、どのAIでも使えます。氏名は含まれず、連絡先は伏せ字にしています。
          {copied === "manual" ? " 自動でコピーできなかったため、選択された文章をコピーしてください。" : ""}
        </p>
        <label htmlFor="external-ai-prompt" className="sr-only">
          AIに貼り付けるプロンプト
        </label>
        <Textarea
          id="external-ai-prompt"
          ref={promptRef}
          value={prompt}
          readOnly
          rows={6}
          className="max-h-48 resize-y bg-canvas font-mono text-xs"
        />
      </section>

      <section className="space-y-2">
        <h3 className="text-sm font-semibold">
          <span className="mr-1.5 inline-flex size-5 items-center justify-center rounded-full bg-primary text-[11px] text-primary-foreground">2</span>
          AIの回答を貼り付けて保存します
        </h3>
        {answerHint ? <p className="text-xs text-muted-foreground">{answerHint}</p> : null}
        <label htmlFor="external-ai-answer" className="sr-only">
          {answerLabel}
        </label>
        <Textarea
          id="external-ai-answer"
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
          placeholder="ここにAIの回答を貼り付け"
          rows={6}
          maxLength={MAX_PASTE_LENGTH}
          disabled={pending}
          className="max-h-72"
        />
      </section>

      {error ? (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <div className="flex justify-end gap-2">
        {onCancel ? (
          <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>
            キャンセル
          </Button>
        ) : null}
        <Button type="button" onClick={save} disabled={pending || !answer.trim()}>
          {pending ? <LoaderCircle className="animate-spin" /> : null}
          {saveLabel}
        </Button>
      </div>
    </div>
  );
}

/** プロンプトの作成（サーバー）→ 手順の表示 を行うダイアログ */
export function ExternalAiDialog({
  trigger,
  title,
  description,
  loadPrompt,
  onSave,
  answerHint,
  saveLabel,
}: {
  trigger: ReactNode;
  title: string;
  description?: string;
  loadPrompt: () => Promise<ActionResult<{ prompt: string }>>;
  /** 保存に成功するとダイアログを閉じる */
  onSave: (answer: string) => Promise<ActionResult<unknown>>;
  answerHint?: ReactNode;
  saveLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [prompt, setPrompt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, startLoading] = useTransition();

  function onOpenChange(next: boolean) {
    setOpen(next);
    if (!next) return;
    setPrompt(null);
    setError(null);
    startLoading(async () => {
      const res = await loadPrompt();
      if (res.ok && res.data) setPrompt(res.data.prompt);
      else setError(res.ok ? "プロンプトを作成できませんでした" : res.error);
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : null}
        </DialogHeader>
        {loading ? (
          <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
            <LoaderCircle className="size-4 animate-spin text-primary" aria-hidden /> プロンプトを作成しています…
          </p>
        ) : error ? (
          <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        ) : prompt ? (
          <ExternalAiSteps
            prompt={prompt}
            answerHint={answerHint}
            saveLabel={saveLabel}
            onCancel={() => setOpen(false)}
            onSave={async (answer) => {
              const res = await onSave(answer);
              if (res.ok) setOpen(false);
              return res;
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
