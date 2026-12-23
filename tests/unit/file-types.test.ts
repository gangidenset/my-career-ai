import { describe, expect, it } from "vitest";
import {
  buildStoragePath,
  detectFileType,
  fileTypeFromName,
  isOwnStoragePath,
  MAX_DOCUMENT_BYTES,
  validateUploadCandidate,
} from "@/lib/documents/file-types";
import { makeDocx, makePdf } from "../support/fixtures";

const USER = "11111111-1111-4111-8111-111111111111";
const FILE = "22222222-2222-4222-8222-222222222222";

describe("ファイル形式の判定", () => {
  it("拡張子から判定（大文字も可）", () => {
    expect(fileTypeFromName("履歴書.PDF")).toBe("pdf");
    expect(fileTypeFromName("cv.docx")).toBe("docx");
    expect(fileTypeFromName("old.doc")).toBe("doc");
    expect(fileTypeFromName("photo.png")).toBeNull();
    expect(fileTypeFromName("noext")).toBeNull();
  });

  it("ファイルの中身（マジックナンバー）から判定", async () => {
    expect(detectFileType(await makePdf(["hello"]))).toBe("pdf");
    expect(detectFileType(await makeDocx(["こんにちは"]))).toBe("docx");
    expect(detectFileType(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0]))).toBe("doc");
    expect(detectFileType(new TextEncoder().encode("plain text"))).toBeNull();
    expect(detectFileType(new Uint8Array())).toBeNull();
  });
});

describe("アップロード前チェック", () => {
  it("サイズ・空・形式", () => {
    expect(validateUploadCandidate({ name: "a.pdf", size: 1000 })).toBeNull();
    expect(validateUploadCandidate({ name: "a.pdf", size: 0 })).toMatch(/空/);
    expect(validateUploadCandidate({ name: "a.pdf", size: MAX_DOCUMENT_BYTES + 1 })).toMatch(/10MB/);
    expect(validateUploadCandidate({ name: "a.exe", size: 10 })).toMatch(/PDF/);
  });
});

describe("Storage のパス", () => {
  it("本人フォルダ配下・UUID名のみ許可（元ファイル名は含めない）", () => {
    const path = buildStoragePath(USER, FILE, "pdf");
    expect(path).toBe(`${USER}/${FILE}.pdf`);
    expect(isOwnStoragePath(path, USER)).toBe(true);
    expect(isOwnStoragePath(path, "33333333-3333-4333-8333-333333333333")).toBe(false);
    expect(isOwnStoragePath(`${USER}/../other/${FILE}.pdf`, USER)).toBe(false);
    expect(isOwnStoragePath(`${USER}/履歴書.pdf`, USER)).toBe(false);
    expect(isOwnStoragePath(`${USER}/${FILE}.exe`, USER)).toBe(false);
  });
});
