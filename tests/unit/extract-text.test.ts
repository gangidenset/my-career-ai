import { describe, expect, it } from "vitest";
import { extractDocumentText, normalizeExtractedText } from "@/lib/documents/extract-text";
import { makeDocx, makeEmptyPdf, makePdf } from "../support/fixtures";

describe("テキスト抽出", () => {
  it("PDFからテキストを抽出", async () => {
    const result = await extractDocumentText(await makePdf(["Work History", "Sample Software Inc. 2020-2026"]), "pdf");
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.text).toContain("Work History");
      expect(result.text).toContain("Sample Software Inc.");
    }
  });

  it("Word（.docx）から日本語テキストを抽出", async () => {
    const result = await extractDocumentText(await makeDocx(["職務経歴書", "架空ソフトウェア株式会社　Webエンジニア"]), "docx");
    expect(result).toEqual({ ok: true, text: "職務経歴書\n\n架空ソフトウェア株式会社 Webエンジニア" });
  });

  it("テキストのないPDFは失敗として案内する", async () => {
    const result = await extractDocumentText(await makeEmptyPdf(), "pdf");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/画像のみ/);
  });

  it("旧形式Word・破損ファイルは失敗", async () => {
    expect((await extractDocumentText(new Uint8Array([1, 2, 3]), "doc")).ok).toBe(false);
    const broken = await extractDocumentText(new TextEncoder().encode("%PDF-broken"), "pdf");
    expect(broken.ok).toBe(false);
  });

  it("空白・空行の正規化", () => {
    expect(normalizeExtractedText("a\u3000\u3000b\r\n\r\n\r\n\r\nc  \n  d")).toBe("a b\n\nc\nd");
  });
});
