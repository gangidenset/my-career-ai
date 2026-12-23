import "server-only";

import mammoth from "mammoth";
import { extractText as extractPdfText, getDocumentProxy } from "unpdf";
import type { DocumentFileType } from "@/lib/documents/file-types";

export const MAX_EXTRACTED_CHARS = 100_000;

export type ExtractionResult =
  | { ok: true; text: string }
  | { ok: false; error: string };

/** 連続する空白・空行を整理する */
export function normalizeExtractedText(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t\u3000]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** PDF / Word からテキストを抽出する（AIは使わない） */
export async function extractDocumentText(
  bytes: Uint8Array,
  type: DocumentFileType,
): Promise<ExtractionResult> {
  try {
    let raw: string;
    if (type === "pdf") {
      const pdf = await getDocumentProxy(new Uint8Array(bytes));
      const { text } = await extractPdfText(pdf, { mergePages: true });
      raw = Array.isArray(text) ? text.join("\n") : text;
    } else if (type === "docx") {
      const { value } = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
      raw = value;
    } else {
      return {
        ok: false,
        error: "旧形式のWord（.doc）は解析に対応していません。.docx またはPDFで保存し直してください。",
      };
    }

    const text = normalizeExtractedText(raw);
    if (text.length === 0) {
      return {
        ok: false,
        error: "テキストを抽出できませんでした（画像のみのPDFの可能性があります）。",
      };
    }
    return { ok: true, text: text.slice(0, MAX_EXTRACTED_CHARS) };
  } catch {
    return { ok: false, error: "ファイルを読み取れませんでした。ファイルが破損していないか確認してください。" };
  }
}
