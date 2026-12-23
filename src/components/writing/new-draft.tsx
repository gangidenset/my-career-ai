"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, PencilLine, Sparkles } from "lucide-react";
import { createManualDraft, getDraftPrompt, saveDraftAnswer } from "@/app/(app)/profile/writing/actions";
import { ExternalAiSteps } from "@/components/ai/external-ai-steps";
import { errorProps, FormField } from "@/components/profile/form-field";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/action-result";
import { DOC_TYPES, WRITING_LIMITS } from "@/lib/validation/writing";
import type { DocType } from "@/types/database";

export type Option = { id: string; label: string };

/**
 * 書類の作成：種類・応募先・元にする書類・依頼内容を選び、AI用のプロンプトを作る（または自分で書く）。
 * 保存した書類は第1版になり、以後は編集・AIで改善するたびに版が増える。
 */
export function NewDraft({
  applications,
  documents,
  defaultType,
  defaultApplicationId,
}: {
  applications: Option[];
  documents: Option[];
  defaultType: DocType;
  defaultApplicationId: string | null;
}) {
  const router = useRouter();
  const [docType, setDocType] = useState<DocType>(defaultType);
  const [applicationId, setApplicationId] = useState(defaultApplicationId ?? "");
  const [documentId, setDocumentId] = useState("");
  const [request, setRequest] = useState("");
  const [mode, setMode] = useState<"form" | "ai" | "manual">("form");
  const [prompt, setPrompt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [manualResult, setManualResult] = useState<ActionResult<{ groupId: string }> | null>(null);
  const [pending, startTransition] = useTransition();

  const meta = DOC_TYPES.find((d) => d.value === docType)!;
  const input = { docType, applicationId, documentId: docType === "cv" || docType === "resume" ? documentId : "", request };
  const manualErrors = manualResult && !manualResult.ok ? (manualResult.fieldErrors ?? {}) : {};

  function makePrompt() {
    setError(null);
    startTransition(async () => {
      const res = await getDraftPrompt(input);
      if (!res.ok || !res.data) {
        setError(res.ok ? "プロンプトを作成できませんでした" : res.error);
        return;
      }
      setPrompt(res.data.prompt);
      setMode("ai");
    });
  }

  function saveManual(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(async () => {
      const res = await createManualDraft({ ok: true }, formData);
      setManualResult(res);
      if (res.ok && res.data) router.push(`/profile/writing/${res.data.groupId}`);
    });
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>作成する書類</CardTitle>
          <CardDescription>{meta.hint}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <fieldset disabled={mode !== "form" || pending} className="grid gap-4 sm:grid-cols-2">
            <FormField id="docType" label="書類の種類" required>
              <NativeSelect id="docType" value={docType} onChange={(e) => setDocType(e.target.value as DocType)} className="w-full">
                {DOC_TYPES.map((d) => (
                  <NativeSelectOption key={d.value} value={d.value}>
                    {d.label}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </FormField>
            <FormField id="applicationId" label="応募先" required={meta.needsApplication} hint={applications.length ? undefined : "応募先は「求人・企業」で登録できます"}>
              <NativeSelect id="applicationId" value={applicationId} onChange={(e) => setApplicationId(e.target.value)} className="w-full">
                <NativeSelectOption value="">{meta.needsApplication ? "選択してください" : "指定しない（汎用）"}</NativeSelectOption>
                {applications.map((a) => (
                  <NativeSelectOption key={a.id} value={a.id}>
                    {a.label}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </FormField>
            {docType === "cv" || docType === "resume" ? (
              <FormField id="documentId" label="元にする書類" hint="アップロード済みで文字を読み取れた書類を改善できます">
                <NativeSelect id="documentId" value={documentId} onChange={(e) => setDocumentId(e.target.value)} className="w-full">
                  <NativeSelectOption value="">使わない（登録情報から作成）</NativeSelectOption>
                  {documents.map((d) => (
                    <NativeSelectOption key={d.id} value={d.id}>
                      {d.label}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </FormField>
            ) : null}
            <div className="sm:col-span-2">
              <FormField id="request" label="依頼内容（任意）" hint="例：マネジメント経験を強調したい／300字以内で">
                <Textarea id="request" rows={3} maxLength={WRITING_LIMITS.request} value={request} onChange={(e) => setRequest(e.target.value)} />
              </FormField>
            </div>
          </fieldset>
          {error ? (
            <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          ) : null}
          {mode === "form" ? (
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setMode("manual")} disabled={pending}>
                <PencilLine /> 自分で書く
              </Button>
              <Button type="button" onClick={makePrompt} disabled={pending}>
                {pending ? <LoaderCircle className="animate-spin" /> : <Sparkles />}
                AIで作成（プロンプトを作成）
              </Button>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {mode === "ai" && prompt ? (
        <Card>
          <CardHeader>
            <CardTitle>AIで下書きを作成</CardTitle>
          </CardHeader>
          <CardContent>
            <ExternalAiSteps
              prompt={prompt}
              answerHint="AIが出力したJSONを貼り付けてください。第1版として保存し、その後編集できます。"
              saveLabel="下書きを保存"
              onCancel={() => setMode("form")}
              onSave={async (answer) => {
                const res = await saveDraftAnswer(input, answer);
                if (res.ok && res.data) router.push(`/profile/writing/${res.data.groupId}`);
                return res;
              }}
            />
          </CardContent>
        </Card>
      ) : null}

      {mode === "manual" ? (
        <Card>
          <CardHeader>
            <CardTitle>自分で書く</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={saveManual} noValidate className="space-y-4">
              <input type="hidden" name="docType" value={docType} />
              <input type="hidden" name="applicationId" value={applicationId} />
              <FormField id="title" label="見出し（任意）" error={manualErrors.title}>
                <Input id="title" name="title" maxLength={WRITING_LIMITS.title} {...errorProps("title", manualErrors.title)} />
              </FormField>
              <FormField id="content" label="本文" required error={manualErrors.content}>
                <Textarea id="content" name="content" rows={12} maxLength={WRITING_LIMITS.content} {...errorProps("content", manualErrors.content)} />
              </FormField>
              {manualResult && !manualResult.ok ? (
                <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {manualErrors.applicationId ?? manualResult.error}
                </p>
              ) : null}
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setMode("form")} disabled={pending}>
                  戻る
                </Button>
                <Button type="submit" disabled={pending}>
                  {pending ? <LoaderCircle className="animate-spin" /> : null}
                  保存する
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
