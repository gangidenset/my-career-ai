"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Upload } from "lucide-react";
import { registerDocument } from "@/app/(app)/profile/document-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import {
  ACCEPT_ATTRIBUTE,
  buildStoragePath,
  DOCUMENT_FILE_TYPES,
  DOCUMENT_KINDS,
  type DocumentKind,
  fileTypeFromName,
  validateUploadCandidate,
} from "@/lib/documents/file-types";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

function defaultTitle(fileName: string): string {
  return fileName.replace(/\.[^.]+$/, "").slice(0, 100);
}

/**
 * 書類アップロード。
 * ブラウザから非公開バケットの本人フォルダへ直接アップロードし（RLSで制限）、
 * サーバー側で形式・サイズを検証して登録・テキスト抽出を行う。
 */
export function DocumentUploader({ userId, enabled }: { userId: string | null; enabled: boolean }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<DocumentKind>("cv");
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const disabled = !enabled || !userId || pending;

  function selectFile(candidate: File | undefined) {
    setMessage(null);
    if (!candidate) return;
    const problem = validateUploadCandidate(candidate);
    if (problem) {
      setError(problem);
      setFile(null);
      return;
    }
    setError(null);
    setFile(candidate);
    setTitle(defaultTitle(candidate.name));
  }

  function reset() {
    setFile(null);
    setTitle("");
    if (inputRef.current) inputRef.current.value = "";
  }

  function upload() {
    if (!file || !userId) return;
    const type = fileTypeFromName(file.name);
    if (!type) return;

    startTransition(async () => {
      setError(null);
      const supabase = createClient();
      const path = buildStoragePath(userId, crypto.randomUUID(), type);
      const { error: uploadError } = await supabase.storage
        .from("documents")
        .upload(path, file, { contentType: DOCUMENT_FILE_TYPES[type].mime, upsert: false });
      if (uploadError) {
        setError("アップロードに失敗しました。通信状況を確認して再度お試しください");
        return;
      }

      const result = await registerDocument({
        storagePath: path,
        fileName: file.name,
        title: title.trim() || defaultTitle(file.name),
        kind,
      });
      if (!result.ok) {
        // 登録できなかったファイルは残さない（サーバー側で削除済みの場合もある）
        await supabase.storage.from("documents").remove([path]);
        setError(result.error);
        return;
      }
      setMessage(result.message ?? "アップロードしました");
      reset();
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (!disabled) selectFile(e.dataTransfer.files[0]);
        }}
        className={cn(
          "flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors",
          dragging ? "border-primary bg-accent" : "bg-muted/30",
          disabled && "opacity-70",
        )}
      >
        <span className="flex size-11 items-center justify-center rounded-full bg-accent text-primary">
          <Upload className="size-5" aria-hidden />
        </span>
        <p className="mt-3 text-sm font-medium">ファイルをドラッグ＆ドロップ</p>
        <p className="mt-1 text-xs text-muted-foreground">PDF・Word（.docx / .doc）・10MBまで ・ 非公開ストレージに保存</p>
        <input
          ref={inputRef}
          id="document-file"
          type="file"
          accept={ACCEPT_ATTRIBUTE}
          className="sr-only"
          disabled={disabled}
          onChange={(e) => selectFile(e.target.files?.[0])}
        />
        <Button type="button" variant="outline" className="mt-4" disabled={disabled} onClick={() => inputRef.current?.click()}>
          ファイルを選択
        </Button>
        {!enabled ? (
          <p className="mt-3 text-xs text-muted-foreground">デモモードではアップロードできません</p>
        ) : null}
      </div>

      {file ? (
        <div className="space-y-3 rounded-lg border p-4">
          <p className="truncate text-sm">
            選択中：<span className="font-medium">{file.name}</span>
          </p>
          <div className="grid gap-3 sm:grid-cols-[1fr_10rem]">
            <div className="space-y-1.5">
              <Label htmlFor="document-title">書類名</Label>
              <Input id="document-title" value={title} maxLength={100} onChange={(e) => setTitle(e.target.value)} disabled={pending} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="document-kind">種類</Label>
              <NativeSelect id="document-kind" value={kind} onChange={(e) => setKind(e.target.value as DocumentKind)} disabled={pending}>
                {DOCUMENT_KINDS.map((k) => (
                  <NativeSelectOption key={k.value} value={k.value}>
                    {k.label}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={reset} disabled={pending}>
              取り消す
            </Button>
            <Button onClick={upload} disabled={pending}>
              {pending ? <LoaderCircle className="animate-spin" /> : <Upload />}
              アップロード
            </Button>
          </div>
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {message ? (
        <p role="status" className="rounded-md bg-accent px-3 py-2 text-sm text-accent-foreground">
          {message}
        </p>
      ) : null}
    </div>
  );
}
