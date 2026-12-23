"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CalendarPlus, ChevronRight, LoaderCircle, Pencil, Sparkles } from "lucide-react";
import {
  addInterview,
  deleteApplication,
  deleteInterview,
  getCompanyResearchPrompt,
  getJobAnalysisPrompt,
  saveApplicationMemo,
  saveCompanyResearchAnswer,
  saveJobAnalysisAnswer,
  updateApplicationStatus,
  updatePosting,
} from "@/app/(app)/jobs/actions";
import { ExternalAiDialog } from "@/components/ai/external-ai-steps";
import { type PostingDefaults, PostingFields, PrioritySelect, StatusSelect } from "@/components/jobs/posting-fields";
import { ActionDialog } from "@/components/profile/action-dialog";
import { ConfirmDelete } from "@/components/profile/confirm-delete";
import { errorProps, FormField } from "@/components/profile/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/action-result";
import { formatDateTime } from "@/lib/format";
import { INTERVIEW_FORMATS, INTERVIEW_STAGES } from "@/lib/validation/jobs";
import type { ScheduledInterview } from "@/lib/data/jobs";

/** その場で保存するフォーム（入力内容を保持したまま結果を表示） */
function useInlineForm(action: (prev: ActionResult, fd: FormData) => Promise<ActionResult>) {
  const [result, setResult] = useState<ActionResult | null>(null);
  const [pending, startTransition] = useTransition();
  const onSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(async () => setResult(await action({ ok: true }, formData)));
  };
  const errors = result && !result.ok ? (result.fieldErrors ?? {}) : {};
  return { result, pending, onSubmit, errors };
}

function ResultMessage({ result }: { result: ActionResult | null }) {
  if (!result) return null;
  return result.ok ? (
    <p role="status" className="text-sm text-primary">
      {result.message ?? "保存しました"}
    </p>
  ) : (
    <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
      {result.error}
    </p>
  );
}

/** 選考状況（ステータス・優先度・回答期限） */
export function StatusForm({
  applicationId,
  status,
  priority,
  responseDeadline,
}: {
  applicationId: string;
  status: string;
  priority: number | null;
  /** datetime-local の値（日本時間） */
  responseDeadline: string;
}) {
  const { result, pending, onSubmit, errors } = useInlineForm(updateApplicationStatus);
  return (
    <form onSubmit={onSubmit} noValidate className="space-y-3">
      <input type="hidden" name="id" value={applicationId} />
      <div className="grid gap-3 sm:grid-cols-3">
        <FormField id="status" label="選考ステータス" error={errors.status}>
          <StatusSelect defaultValue={status} error={errors.status} />
        </FormField>
        <FormField id="priority" label="優先度" error={errors.priority}>
          <PrioritySelect defaultValue={priority?.toString() ?? ""} error={errors.priority} />
        </FormField>
        <FormField id="responseDeadline" label="回答期限" error={errors.responseDeadline}>
          <Input id="responseDeadline" name="responseDeadline" type="datetime-local" defaultValue={responseDeadline} {...errorProps("responseDeadline", errors.responseDeadline)} />
        </FormField>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-3">
        <ResultMessage result={result} />
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? <LoaderCircle className="animate-spin" /> : null}
          選考状況を保存
        </Button>
      </div>
    </form>
  );
}

export function MemoForm({ applicationId, memo }: { applicationId: string; memo: string }) {
  const { result, pending, onSubmit, errors } = useInlineForm(saveApplicationMemo);
  return (
    <form onSubmit={onSubmit} noValidate className="space-y-3">
      <input type="hidden" name="id" value={applicationId} />
      <FormField id="memo" label="企業別メモ" hint="面接の印象・条件・気になる点など" error={errors.memo}>
        <Textarea id="memo" name="memo" rows={8} defaultValue={memo} maxLength={10000} {...errorProps("memo", errors.memo)} />
      </FormField>
      <div className="flex flex-wrap items-center justify-end gap-3">
        <ResultMessage result={result} />
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? <LoaderCircle className="animate-spin" /> : null}
          メモを保存
        </Button>
      </div>
    </form>
  );
}

export function EditPostingDialog({ applicationId, defaults }: { applicationId: string; defaults: PostingDefaults }) {
  return (
    <ActionDialog
      title="企業・求人情報を編集"
      action={updatePosting}
      trigger={
        <Button variant="outline" size="sm">
          <Pencil /> 編集
        </Button>
      }
    >
      {(errors) => (
        <>
          <input type="hidden" name="id" value={applicationId} />
          <PostingFields defaults={defaults} errors={errors} />
        </>
      )}
    </ActionDialog>
  );
}

export function DeleteApplicationButton({ applicationId, name }: { applicationId: string; name: string }) {
  const router = useRouter();
  return (
    <ConfirmDelete
      label="応募先"
      description={`「${name}」の求人情報・選考状況・面接予定・AI分析を削除します。この操作は元に戻せません。`}
      onConfirm={async () => {
        const res = await deleteApplication(applicationId);
        if (res.ok) router.push("/jobs");
        return res;
      }}
    />
  );
}

export function AddInterviewDialog({ applicationId }: { applicationId: string }) {
  return (
    <ActionDialog
      title="面接予定を追加"
      description="面接の確定・変更の連絡は、企業とのやり取りでご自身で行ってください。ここでは予定を記録します。"
      action={addInterview}
      trigger={
        <Button variant="outline" size="sm">
          <CalendarPlus /> 面接予定を追加
        </Button>
      }
    >
      {(e) => (
        <>
          <input type="hidden" name="applicationId" value={applicationId} />
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="stage" label="種類" required error={e.stage}>
              <NativeSelect id="stage" name="stage" defaultValue="first" className="w-full" {...errorProps("stage", e.stage)}>
                {INTERVIEW_STAGES.map((s) => (
                  <NativeSelectOption key={s.value} value={s.value}>
                    {s.label}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </FormField>
            <FormField id="scheduledAt" label="日時" hint="未定なら空欄（面接対策を先に始められます）" error={e.scheduledAt}>
              <Input id="scheduledAt" name="scheduledAt" type="datetime-local" {...errorProps("scheduledAt", e.scheduledAt)} />
            </FormField>
            <FormField id="format" label="形式" error={e.format}>
              <NativeSelect id="format" name="format" defaultValue="" className="w-full" {...errorProps("format", e.format)}>
                <NativeSelectOption value="">未定</NativeSelectOption>
                {INTERVIEW_FORMATS.map((f) => (
                  <NativeSelectOption key={f.value} value={f.value}>
                    {f.label}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </FormField>
            <FormField id="locationOrUrl" label="場所・URL" error={e.locationOrUrl}>
              <Input id="locationOrUrl" name="locationOrUrl" maxLength={500} {...errorProps("locationOrUrl", e.locationOrUrl)} />
            </FormField>
          </div>
        </>
      )}
    </ActionDialog>
  );
}

const RESULT_LABEL = { passed: "通過", failed: "見送り", pending: null } as const;

export function InterviewList({ interviews, editable, applicationId }: { interviews: ScheduledInterview[]; editable: boolean; applicationId: string }) {
  if (interviews.length === 0) return <p className="text-sm text-muted-foreground">面接予定はまだありません</p>;
  return (
    <ul className="divide-y" data-testid="interview-list">
      {interviews.map((i) => {
        const stage = INTERVIEW_STAGES.find((s) => s.value === i.stage)?.label ?? "面接";
        return (
          <li key={i.id} className="flex items-center gap-3 py-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">
                {stage}
                {i.result && RESULT_LABEL[i.result] ? (
                  <span className="ml-2 text-xs font-normal text-primary">{RESULT_LABEL[i.result]}</span>
                ) : i.past ? (
                  <span className="ml-2 text-xs font-normal text-muted-foreground">実施済み</span>
                ) : null}
                {i.prepared ? <span className="ml-2 text-xs font-normal text-muted-foreground">想定質問あり</span> : null}
              </p>
              <p className="text-xs text-muted-foreground">
                {i.scheduledAt ? formatDateTime(i.scheduledAt) : "日時未定"}
                {i.format ? ` ・ ${INTERVIEW_FORMATS.find((f) => f.value === i.format)?.label}` : ""}
                {i.locationOrUrl ? ` ・ ${i.locationOrUrl}` : ""}
              </p>
            </div>
            {editable ? (
              <Button asChild variant="outline" size="sm">
                <Link href={`/jobs/${applicationId}/interviews/${i.id}`}>
                  対策・記録 <ChevronRight />
                </Link>
              </Button>
            ) : null}
            {editable ? (
              <ConfirmDelete label="面接予定" description={`${stage}の予定を削除します。`} onConfirm={() => deleteInterview(i.id)} />
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

/** 求人分析（経歴とのマッチング）：任意のAIに貼り付けて結果を保存 */
export function JobAnalysisDialog({ applicationId, label, disabled }: { applicationId: string; label: string; disabled?: boolean }) {
  const router = useRouter();
  return (
    <ExternalAiDialog
      title="求人分析（経歴とのマッチング）"
      description="あなたのプロフィール・職歴・前回のキャリア分析と、この求人を比較するプロンプトを作成します。"
      loadPrompt={() => getJobAnalysisPrompt(applicationId)}
      answerHint="AIが出力したJSONを貼り付けてください。適合度は一覧にも表示されます。"
      saveLabel="分析結果を保存"
      onSave={async (answer) => {
        const res = await saveJobAnalysisAnswer(applicationId, answer);
        if (res.ok) router.refresh();
        return res;
      }}
      trigger={
        <Button disabled={disabled}>
          <Sparkles /> {label}
        </Button>
      }
    />
  );
}

/** 企業研究：Web検索ができるAIに貼り付けて結果を保存 */
export function CompanyResearchDialog({ applicationId, label, disabled }: { applicationId: string; label: string; disabled?: boolean }) {
  const router = useRouter();
  return (
    <ExternalAiDialog
      title="企業研究"
      description="企業名・求人内容から、公開情報をもとに企業を調べてもらうプロンプトを作成します。Web検索ができるAIを使ってください。"
      loadPrompt={() => getCompanyResearchPrompt(applicationId)}
      answerHint="AIが出力したJSONを貼り付けてください。企業概要は企業情報にも反映されます。"
      saveLabel="企業研究を保存"
      onSave={async (answer) => {
        const res = await saveCompanyResearchAnswer(applicationId, answer);
        if (res.ok) router.refresh();
        return res;
      }}
      trigger={
        <Button disabled={disabled}>
          <Sparkles /> {label}
        </Button>
      }
    />
  );
}

