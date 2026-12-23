"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BadgeCheck, Bot, Check, Copy, LoaderCircle, Pencil, Sparkles, UserRound } from "lucide-react";
import { deleteDraft, getImprovePrompt, saveDraftVersion, saveImproveAnswer, setFinalVersion } from "@/app/(app)/profile/writing/actions";
import { ExternalAiDialog } from "@/components/ai/external-ai-steps";
import { ConfirmDelete } from "@/components/profile/confirm-delete";
import { errorProps, FormField } from "@/components/profile/form-field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/action-result";
import type { DraftDetail, DraftVersion } from "@/lib/data/writing";
import { formatDateTime } from "@/lib/format";
import { WRITING_LIMITS } from "@/lib/validation/writing";

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          setCopied(false);
        }
      }}
    >
      {copied ? <Check /> : <Copy />} {copied ? "コピーしました" : "コピー"}
    </Button>
  );
}

/** 最終確定（本人の承認）。確定はこの画面での本人の操作でのみ行う */
function FinalizeButton({ version, isFinal }: { version: DraftVersion; isFinal: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const run = () =>
    startTransition(async () => {
      const res = await setFinalVersion(version.id, !isFinal);
      if (res.ok) {
        setOpen(false);
        router.refresh();
      } else setError(res.error);
    });
  return (
    <Dialog open={open} onOpenChange={(v) => !pending && (setOpen(v), setError(null))}>
      <DialogTrigger asChild>
        <Button type="button" size="sm" variant={isFinal ? "outline" : "default"}>
          <BadgeCheck /> {isFinal ? "確定を取り消す" : `第${version.version}版を最終版にする`}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isFinal ? "最終版の確定を取り消しますか？" : `第${version.version}版を最終版として確定しますか？`}</DialogTitle>
          <DialogDescription>
            {isFinal
              ? "下書きに戻ります。内容は削除されません。"
              : "内容を確認したうえで確定してください。確定は記録として残ります。応募書類の提出はアプリからは行いません（ご自身で提出してください）。"}
          </DialogDescription>
        </DialogHeader>
        {error ? (
          <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>
            キャンセル
          </Button>
          <Button onClick={run} disabled={pending}>
            {pending ? <LoaderCircle className="animate-spin" /> : null}
            {isFinal ? "取り消す" : "確定する"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Author({ v }: { v: DraftVersion }) {
  return v.createdBy === "ai" ? (
    <Badge variant="secondary">
      <Bot /> AIが作成
    </Badge>
  ) : (
    <Badge variant="outline">
      <UserRound /> 本人が作成
    </Badge>
  );
}

export function DraftDetailView({ draft, editable }: { draft: DraftDetail; editable: boolean }) {
  const router = useRouter();
  const latest = draft.versions[0];
  const [editing, setEditing] = useState(false);
  const [request, setRequest] = useState("");
  const [result, setResult] = useState<ActionResult | null>(null);
  // 保存メッセージは、保存した版が最新のあいだだけ表示する（AIで改善した後などに古い表示が残らないように）
  const [savedVersion, setSavedVersion] = useState<number | null>(null);
  const [pending, startTransition] = useTransition();
  const errors = result && !result.ok ? (result.fieldErrors ?? {}) : {};

  function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(async () => {
      const res = await saveDraftVersion({ ok: true }, formData);
      setResult(res);
      if (res.ok) {
        setSavedVersion(latest.version + 1);
        setEditing(false);
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
          <div className="space-y-1.5">
            <CardTitle className="flex flex-wrap items-center gap-2">
              最新版（第{latest.version}版）
              {latest.isFinal ? <Badge>最終版</Badge> : null}
            </CardTitle>
            <CardDescription className="flex flex-wrap items-center gap-2">
              <Author v={latest} /> {formatDateTime(latest.createdAt)}
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <CopyButton text={latest.content} />
            {editable && !editing ? (
              <Button type="button" variant="outline" size="sm" onClick={() => setEditing(true)}>
                <Pencil /> 編集
              </Button>
            ) : null}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {editing ? (
            <form onSubmit={save} noValidate className="space-y-4">
              <input type="hidden" name="groupId" value={draft.groupId} />
              <FormField id="content" label="本文" error={errors.content}>
                <Textarea id="content" name="content" rows={16} defaultValue={latest.content} maxLength={WRITING_LIMITS.content} {...errorProps("content", errors.content)} />
              </FormField>
              <FormField id="changeNote" label="変更メモ（任意）" error={errors.changeNote}>
                <Input id="changeNote" name="changeNote" maxLength={WRITING_LIMITS.note} placeholder="例：数字を具体的にした" />
              </FormField>
              {result && !result.ok ? (
                <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {result.error}
                </p>
              ) : null}
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setEditing(false)} disabled={pending}>
                  キャンセル
                </Button>
                <Button type="submit" disabled={pending}>
                  {pending ? <LoaderCircle className="animate-spin" /> : null}
                  新しい版として保存
                </Button>
              </div>
            </form>
          ) : (
            <div className="rounded-lg border bg-muted/30 p-4 text-sm leading-relaxed whitespace-pre-wrap" data-testid="draft-content">
              {latest.content}
            </div>
          )}
          {result?.ok && savedVersion === latest.version ? (
            <p role="status" className="text-sm text-primary">
              {result.message}
            </p>
          ) : null}
          {latest.changeNote ? <p className="text-xs whitespace-pre-wrap text-muted-foreground">{latest.changeNote}</p> : null}
          {editable && !editing ? (
            <div className="flex flex-wrap justify-end gap-2">
              <FinalizeButton version={latest} isFinal={latest.isFinal} />
            </div>
          ) : null}
        </CardContent>
      </Card>

      {editable ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="size-4 text-primary" aria-hidden /> AIで改善
            </CardTitle>
            <CardDescription>最新版をもとに、プロフィール{draft.applicationId ? "と応募先の求人" : ""}に合わせて改善します。結果は新しい版として保存されます。</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <FormField id="improve-request" label="改善の依頼（任意）">
              <Textarea id="improve-request" rows={2} maxLength={WRITING_LIMITS.request} value={request} onChange={(e) => setRequest(e.target.value)} placeholder="例：もっと簡潔に／リーダー経験を強調" />
            </FormField>
            <div className="flex justify-end">
              <ExternalAiDialog
                title="AIで改善"
                loadPrompt={() => getImprovePrompt({ groupId: draft.groupId, request })}
                answerHint="AIが出力したJSONを貼り付けてください。新しい版として保存します。"
                saveLabel="改善版を保存"
                onSave={async (answer) => {
                  const res = await saveImproveAnswer(draft.groupId, answer);
                  if (res.ok) router.refresh();
                  return res;
                }}
                trigger={
                  <Button>
                    <Sparkles /> 改善用のプロンプトを作成
                  </Button>
                }
              />
            </div>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>変更履歴（{draft.versions.length}版）</CardTitle>
        </CardHeader>
        <CardContent>
          <ol className="space-y-2" data-testid="version-list">
            {draft.versions.map((v) => (
              <li key={v.id}>
                <details className="group rounded-lg border px-4 py-3">
                  <summary className="flex cursor-pointer flex-wrap items-center gap-2 text-sm">
                    <span className="font-medium">第{v.version}版</span>
                    {v.isFinal ? <Badge>最終版</Badge> : null}
                    <Author v={v} />
                    <span className="text-xs text-muted-foreground">{formatDateTime(v.createdAt)}</span>
                  </summary>
                  <div className="mt-3 space-y-3">
                    {v.changeNote ? <p className="text-xs whitespace-pre-wrap text-muted-foreground">{v.changeNote}</p> : null}
                    <div className="rounded-md bg-muted/30 p-3 text-sm whitespace-pre-wrap">{v.content}</div>
                    <div className="flex flex-wrap justify-end gap-2">
                      <CopyButton text={v.content} />
                      {editable && v.id !== latest.id ? <FinalizeButton version={v} isFinal={v.isFinal} /> : null}
                    </div>
                  </div>
                </details>
              </li>
            ))}
          </ol>
          {editable ? (
            <div className="mt-4 flex items-center justify-end gap-2 text-sm text-muted-foreground">
              この書類（全版）を削除
              <ConfirmDelete
                label="書類"
                description="すべての版を削除します。この操作は元に戻せません。"
                onConfirm={async () => {
                  const res = await deleteDraft(draft.groupId);
                  if (res.ok) router.push(draft.applicationId ? `/jobs/${draft.applicationId}` : "/profile?tab=documents");
                  return res;
                }}
              />
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
