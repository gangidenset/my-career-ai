"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CircleCheck, Download, LoaderCircle, PencilLine, Sparkles } from "lucide-react";
import { createApplication, fetchJobPage, getPostingPrompt, parsePostingAnswer } from "@/app/(app)/jobs/actions";
import { ExternalAiSteps } from "@/components/ai/external-ai-steps";
import { type PostingDefaults, PostingFields, PrioritySelect, StatusSelect } from "@/components/jobs/posting-fields";
import { FormField } from "@/components/profile/form-field";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/action-result";

type Step = "url" | "paste" | "prompt" | "form";
type Defaults = PostingDefaults & { fetchedAt?: string | null };

/**
 * 求人の登録。
 * URLを読み込み、ページ内の求人データがあれば自動入力。なければ本文から任意のAI用のプロンプトを作る。
 * 取得できない場合は本文の貼り付け・手動入力に切り替える。最後に必ず本人が内容を確認して登録する。
 */
export function NewApplication({ enabled }: { enabled: boolean }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>("url");
  const [url, setUrl] = useState("");
  const [pageText, setPageText] = useState("");
  const [defaults, setDefaults] = useState<Defaults>({});
  const [formKey, setFormKey] = useState(0);
  const [prompt, setPrompt] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  // React の form action は送信後に入力欄をリセットするため、入力エラー時に内容が消えないよう手動で送信する
  const [state, setState] = useState<ActionResult<{ id: string }>>({ ok: true });
  const [saving, startSaving] = useTransition();

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startSaving(async () => {
      const res = await createApplication({ ok: true }, formData);
      setState(res);
      if (res.ok && res.data) router.push(`/jobs/${res.data.id}`);
    });
  }

  function showForm(next: Defaults, message: string | null) {
    setDefaults(next);
    setFormKey((k) => k + 1);
    setNotice(message);
    setError(null);
    setStep("form");
  }

  function makePrompt(input: { url: string | null; pageText: string | null }) {
    setError(null);
    startTransition(async () => {
      const res = await getPostingPrompt(input);
      if (!res.ok || !res.data) {
        setError(res.ok ? "プロンプトを作成できませんでした" : res.error);
        return;
      }
      setPrompt(res.data.prompt);
      setStep("prompt");
    });
  }

  function loadUrl() {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const res = await fetchJobPage(url.trim());
      if (!res.ok || !res.data) {
        setError(`${res.ok ? "ページを取得できませんでした" : res.error}。求人ページの本文を貼り付けるか、手動で入力してください。`);
        setStep("paste");
        return;
      }
      const page = res.data;
      setUrl(page.url);
      if (page.structured) {
        showForm(
          { ...page.structured, websiteUrl: page.structured.companyWebsite, url: page.url, fetchedAt: page.fetchedAt },
          "ページに含まれる求人データから自動入力しました。内容を確認・修正してから登録してください。",
        );
        if (page.pageText) setPageText(page.pageText);
        return;
      }
      if (page.pageText) {
        setPageText(page.pageText);
        setDefaults({ url: page.url, fetchedAt: page.fetchedAt });
        const promptRes = await getPostingPrompt({ url: page.url, pageText: page.pageText });
        if (promptRes.ok && promptRes.data) {
          setPrompt(promptRes.data.prompt);
          setStep("prompt");
          return;
        }
      }
      setError("ページから求人の本文を読み取れませんでした。本文を貼り付けるか、手動で入力してください。");
      setStep("paste");
    });
  }

  async function onAnswer(answer: string) {
    const res = await parsePostingAnswer(answer);
    if (res.ok && res.data) {
      const d = res.data;
      showForm(
        { ...d, websiteUrl: d.companyWebsite, url: url || null, fetchedAt: defaults.fetchedAt ?? null },
        "AIの回答から入力しました。求人票と見比べて、内容を確認・修正してから登録してください。",
      );
    }
    return res;
  }

  const fieldErrors = !state.ok ? (state.fieldErrors ?? {}) : {};

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Download className="size-4 text-primary" aria-hidden /> 求人URLから読み込む
          </CardTitle>
          <CardDescription>
            公開されている求人ページを1回だけ読み込みます。ログインが必要なページや、自動取得を禁止しているサイトは読み込みません。
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <form
            className="flex flex-col gap-2 sm:flex-row"
            onSubmit={(e) => {
              e.preventDefault();
              if (url.trim()) loadUrl();
            }}
          >
            <label htmlFor="job-url" className="sr-only">
              求人URL
            </label>
            <Input
              id="job-url"
              type="url"
              inputMode="url"
              placeholder="https://"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              disabled={!enabled || pending}
            />
            <Button type="submit" disabled={!enabled || pending || !url.trim()} className="shrink-0">
              {pending ? <LoaderCircle className="animate-spin" /> : <Download />}
              ページを読み込む
            </Button>
          </form>
          <Button
            type="button"
            variant="link"
            className="h-auto px-0"
            disabled={!enabled}
            onClick={() => showForm({ url: url.trim() || null }, null)}
          >
            <PencilLine /> URLを使わずに手動で入力する
          </Button>
          {error ? (
            <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          ) : null}
        </CardContent>
      </Card>

      {step === "paste" ? (
        <Card>
          <CardHeader>
            <CardTitle>求人の本文から作成</CardTitle>
            <CardDescription>求人ページの本文をコピーして貼り付けると、任意のAIで項目を読み取るためのプロンプトを作成します。</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <label htmlFor="page-text" className="sr-only">
              求人の本文
            </label>
            <Textarea id="page-text" rows={8} value={pageText} onChange={(e) => setPageText(e.target.value)} placeholder="求人ページの本文を貼り付け" maxLength={60000} />
            <div className="flex flex-wrap gap-2">
              <Button type="button" disabled={pending || !pageText.trim()} onClick={() => makePrompt({ url: url.trim() || null, pageText })}>
                <Sparkles /> 本文からプロンプトを作成
              </Button>
              {url.trim() ? (
                <Button type="button" variant="outline" disabled={pending} onClick={() => makePrompt({ url: url.trim(), pageText: null })}>
                  URLだけで作成（Webを閲覧できるAI向け）
                </Button>
              ) : null}
              <Button type="button" variant="outline" onClick={() => showForm({ url: url.trim() || null }, null)}>
                <PencilLine /> 手動で入力する
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {step === "prompt" && prompt ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="size-4 text-primary" aria-hidden /> AIで求人票を読み取る
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ExternalAiSteps
              prompt={prompt}
              answerHint="AIが出力したJSONを貼り付けてください。内容は登録前に確認・修正できます。"
              saveLabel="回答を読み込む"
              onSave={onAnswer}
              onCancel={() => showForm({ url: url || null, fetchedAt: defaults.fetchedAt ?? null }, null)}
            />
          </CardContent>
        </Card>
      ) : null}

      {step === "form" ? (
        <Card>
          <CardHeader>
            <CardTitle>内容を確認して登録</CardTitle>
            {notice ? (
              <p role="status" className="flex items-start gap-2 rounded-md bg-accent px-3 py-2 text-sm text-accent-foreground">
                <CircleCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden /> {notice}
              </p>
            ) : null}
          </CardHeader>
          <CardContent>
            <form key={formKey} onSubmit={submit} noValidate className="space-y-6">
              <fieldset disabled={saving} className="space-y-6">
                <PostingFields defaults={defaults} errors={fieldErrors} />
                <input type="hidden" name="fetchedAt" value={defaults.fetchedAt ?? ""} />
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField id="status" label="選考ステータス" error={fieldErrors.status}>
                    <StatusSelect />
                  </FormField>
                  <FormField id="priority" label="優先度" error={fieldErrors.priority}>
                    <PrioritySelect />
                  </FormField>
                </div>
              </fieldset>
              {!state.ok ? (
                <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {state.error}
                </p>
              ) : null}
              <div className="flex justify-end">
                <Button type="submit" disabled={saving}>
                  {saving ? <LoaderCircle className="animate-spin" /> : null}
                  登録する
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
