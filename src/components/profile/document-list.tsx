"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { CircleAlert, Download, FileText, ListChecks, LoaderCircle, Pencil, Sparkles } from "lucide-react";
import { analyzeDocument, deleteDocument, getDocumentPrompt, saveDocumentAnswer, updateDocument } from "@/app/(app)/profile/document-actions";
import { ExternalAiDialog } from "@/components/ai/external-ai-steps";
import { ConfirmDelete } from "@/components/profile/confirm-delete";
import { FormField } from "@/components/profile/form-field";
import { ActionDialog } from "@/components/profile/action-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { DOCUMENT_KINDS, documentKindLabel, type DocumentKind } from "@/lib/documents/file-types";
import { formatDateTime, formatFileSize } from "@/lib/format";
import type { DocumentFile } from "@/types/domain";

function StatusLine({ doc }: { doc: DocumentFile }) {
  if (doc.extractionStatus === "failed") {
    return (
      <p className="flex items-start gap-1.5 text-xs text-destructive">
        <CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        {doc.extractionError ?? "テキストを抽出できませんでした"}
      </p>
    );
  }
  if (doc.aiParseStatus === "failed") {
    return (
      <p className="flex items-start gap-1.5 text-xs text-destructive">
        <CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        {doc.aiParseError ?? "AI解析に失敗しました"}
      </p>
    );
  }
  if (doc.aiParseStatus === "done") {
    return (
      <p className="text-xs text-muted-foreground">
        {doc.appliedAt ? "AI解析済み・プロフィールに反映済み" : "AI解析済み・内容を確認してプロフィールに反映できます"}
      </p>
    );
  }
  if (doc.extractionStatus === "done") {
    return <p className="text-xs text-muted-foreground">テキスト抽出済み・AIで解析できます</p>;
  }
  return null;
}

function RenameDialog({ doc }: { doc: DocumentFile }) {
  return (
    <ActionDialog
      trigger={
        <Button variant="ghost" size="icon-sm" aria-label={`${doc.title}の名前を変更`}>
          <Pencil />
        </Button>
      }
      title="書類情報を編集"
      action={async (_prev, formData) =>
        updateDocument({
          id: doc.id,
          title: String(formData.get("title") ?? ""),
          kind: String(formData.get("kind") ?? "") as DocumentKind,
        })
      }
    >
      {(e) => (
        <>
          <FormField id={`title-${doc.id}`} label="書類名" error={e.title} required>
            <Input id={`title-${doc.id}`} name="title" defaultValue={doc.title} maxLength={100} />
          </FormField>
          <FormField id={`kind-${doc.id}`} label="種類">
            <NativeSelect id={`kind-${doc.id}`} name="kind" defaultValue={doc.kind}>
              {DOCUMENT_KINDS.map((k) => (
                <NativeSelectOption key={k.value} value={k.value}>
                  {k.label}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </FormField>
        </>
      )}
    </ActionDialog>
  );
}

function DocumentItem({ doc, editable, aiEnabled }: { doc: DocumentFile; editable: boolean; aiEnabled: boolean }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const canAnalyze = editable && doc.extractionStatus === "done";
  const analyzeLabel = doc.aiParseStatus === "done" ? "再解析" : "AIで解析";
  const analyzing = pending || doc.aiParseStatus === "processing";

  return (
    <li className="space-y-2 py-4">
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent text-primary">
          <FileText className="size-4" aria-hidden />
        </span>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate text-sm font-medium">{doc.title}</p>
            <Badge variant="secondary">{documentKindLabel(doc.kind)}</Badge>
          </div>
          <p className="truncate text-xs text-muted-foreground">
            {doc.fileName} ・ {formatFileSize(doc.sizeBytes)} ・ {formatDateTime(doc.uploadedAt)}
          </p>
          <StatusLine doc={doc} />
        </div>
        {editable ? (
          <div className="flex shrink-0 items-center">
            <Button asChild variant="ghost" size="icon-sm" aria-label={`${doc.title}をダウンロード`}>
              <a href={`/profile/documents/${doc.id}/download`}>
                <Download />
              </a>
            </Button>
            <RenameDialog doc={doc} />
            <ConfirmDelete
              label="書類"
              description={`「${doc.title}」の元ファイルと解析データを削除します。この操作は元に戻せません。`}
              onConfirm={() => deleteDocument(doc.id)}
            />
          </div>
        ) : null}
      </div>

      {editable && doc.extractionStatus === "done" ? (
        <div className="flex flex-wrap gap-2 pl-12">
          {aiEnabled ? (
            <Button
              size="sm"
              variant={doc.aiParseStatus === "done" ? "outline" : "default"}
              disabled={!canAnalyze || analyzing}
              onClick={() =>
                startTransition(async () => {
                  setError(null);
                  const res = await analyzeDocument(doc.id);
                  if (!res.ok) setError(res.error);
                })
              }
            >
              {analyzing ? <LoaderCircle className="animate-spin" /> : <Sparkles />}
              {analyzing ? "解析中…" : analyzeLabel}
            </Button>
          ) : (
            // APIキーがない場合：プロンプトを任意のAIに貼り付けて解析する
            <ExternalAiDialog
              title={`書類の解析：${doc.title}`}
              description="書類のテキスト（連絡先は伏せ字）を含むプロンプトを作成します。AIの回答（JSON）を貼り付けると、確認画面で内容を確かめてからプロフィールに反映できます。"
              loadPrompt={() => getDocumentPrompt(doc.id)}
              onSave={(answer) => saveDocumentAnswer(doc.id, answer)}
              answerHint="AIが出力したJSONを貼り付けてください（```json で囲まれていても構いません）。"
              saveLabel="解析結果を保存"
              trigger={
                <Button size="sm" variant={doc.aiParseStatus === "done" ? "outline" : "default"} disabled={!canAnalyze}>
                  <Sparkles /> {analyzeLabel}
                </Button>
              }
            />
          )}
          {doc.aiParseStatus === "done" ? (
            <Button asChild size="sm">
              <Link href={`/profile/documents/${doc.id}/review`}>
                <ListChecks /> 解析結果を確認
              </Link>
            </Button>
          ) : null}
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="ml-12 rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </li>
  );
}

export function DocumentList({
  documents,
  editable,
  aiEnabled,
}: {
  documents: DocumentFile[];
  editable: boolean;
  aiEnabled: boolean;
}) {
  if (documents.length === 0) {
    return <p className="py-6 text-center text-sm text-muted-foreground">まだ書類はありません</p>;
  }
  return (
    <ul className="divide-y" data-testid="document-list">
      {documents.map((doc) => (
        <DocumentItem key={doc.id} doc={doc} editable={editable} aiEnabled={aiEnabled} />
      ))}
    </ul>
  );
}
