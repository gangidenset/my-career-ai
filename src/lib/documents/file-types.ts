/**
 * アップロード可能な書類ファイルの定義と判定（ブラウザ・サーバー共通）。
 * Storage バケットの allowed_mime_types / file_size_limit と一致させること。
 */

export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024; // 10MB

export const DOCUMENT_FILE_TYPES = {
  pdf: { mime: "application/pdf", extension: "pdf", label: "PDF" },
  docx: {
    mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    extension: "docx",
    label: "Word（.docx）",
  },
  doc: { mime: "application/msword", extension: "doc", label: "Word（.doc）" },
} as const;

export type DocumentFileType = keyof typeof DOCUMENT_FILE_TYPES;

export const ACCEPT_ATTRIBUTE = Object.values(DOCUMENT_FILE_TYPES)
  .flatMap((t) => [`.${t.extension}`, t.mime])
  .join(",");

export const DOCUMENT_KINDS = [
  { value: "cv", label: "職務経歴書" },
  { value: "resume", label: "履歴書" },
  { value: "other", label: "その他" },
] as const;

export type DocumentKind = (typeof DOCUMENT_KINDS)[number]["value"];

export function documentKindLabel(kind: DocumentKind): string {
  return DOCUMENT_KINDS.find((k) => k.value === kind)?.label ?? kind;
}

/** ファイル名の拡張子から種別を判定 */
export function fileTypeFromName(fileName: string): DocumentFileType | null {
  const ext = fileName.toLowerCase().split(".").pop();
  if (ext === "pdf" || ext === "docx" || ext === "doc") return ext;
  return null;
}

/** ファイル先頭のバイト列（マジックナンバー）から種別を判定 */
export function detectFileType(bytes: Uint8Array): DocumentFileType | null {
  const startsWith = (sig: number[]) => sig.every((b, i) => bytes[i] === b);
  if (startsWith([0x25, 0x50, 0x44, 0x46, 0x2d])) return "pdf"; // %PDF-
  if (startsWith([0x50, 0x4b, 0x03, 0x04])) return "docx"; // ZIP (OOXML)
  if (startsWith([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) return "doc"; // OLE2
  return null;
}

/** アップロード前のクライアント側チェック。問題があればエラーメッセージを返す */
export function validateUploadCandidate(file: { name: string; size: number }): string | null {
  if (file.size === 0) return "空のファイルはアップロードできません";
  if (file.size > MAX_DOCUMENT_BYTES) return "ファイルサイズは10MB以下にしてください";
  if (!fileTypeFromName(file.name)) return "PDFまたはWord（.docx / .doc）ファイルを選択してください";
  return null;
}

/** Storage 上のパス：{userId}/{uuid}.{ext}（元のファイル名は含めない） */
export function buildStoragePath(userId: string, uuid: string, type: DocumentFileType): string {
  return `${userId}/${uuid}.${DOCUMENT_FILE_TYPES[type].extension}`;
}

const STORAGE_PATH_PATTERN =
  /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(pdf|docx|doc)$/;

/** パスが本人のフォルダ配下の正しい形式か */
export function isOwnStoragePath(path: string, userId: string): boolean {
  const match = STORAGE_PATH_PATTERN.exec(path);
  return match !== null && match[1] === userId.toLowerCase();
}
