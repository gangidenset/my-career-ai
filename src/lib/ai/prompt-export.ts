import { z } from "zod";

/**
 * 「どのAIにも渡せるプロンプト」の共通処理。
 * アプリから AI API を呼ばずに、本人がプロンプトをコピーして任意のAI（ChatGPT・Claude・Gemini など）に貼り付け、
 * その回答をアプリに貼り戻して保存する運用のための関数群。
 */

/** zod スキーマを、AIに示すJSON Schema（説明つき）の文字列にする */
export function jsonSchemaText(schema: z.ZodType): string {
  return JSON.stringify(z.toJSONSchema(schema, { io: "input" }), null, 2);
}

/** 構造化した結果（JSON）を返してもらうためのプロンプト */
export function buildJsonPrompt({
  instructions,
  data,
  task,
  schema,
}: {
  instructions: string;
  data: string;
  task: string;
  schema: z.ZodType;
}): string {
  return [
    "# あなたへの依頼",
    instructions,
    "",
    "# 参照するデータ",
    data,
    "",
    "# 作業",
    task,
    "",
    "# 出力形式（厳守）",
    "- 次の JSON Schema に従った JSON オブジェクトを1つだけ出力してください。",
    "- JSON 以外の文章・説明は付けないでください（```json で囲むのは可）。",
    "- 値が分からない項目は、スキーマで null が許されていれば null、配列なら空配列にしてください。",
    "",
    "```json",
    jsonSchemaText(schema),
    "```",
  ].join("\n");
}

/** 貼り付けられたAIの回答から JSON を取り出す（```json のコードブロックや前後の文章があっても可） */
export function parseJsonFromText(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = (fenced ? fenced[1] : text).trim();
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(candidate.slice(start, end + 1));
  } catch {
    return null;
  }
}

/** スキーマに合わない場合の、利用者向けの説明（どの項目が問題か） */
export function describeIssues(error: z.ZodError, max = 3): string {
  const items = error.issues.slice(0, max).map((i) => (i.path.length ? i.path.join(".") : "全体"));
  return `AIの回答が決められた形式と一致しません（問題のある項目：${items.join("、")}${error.issues.length > max ? " ほか" : ""}）。AIに「指定のJSON Schemaに厳密に従って出力し直して」と依頼してください`;
}

/** 貼り付けられた回答をスキーマで検証する */
export function parsePastedJson<T>(
  schema: z.ZodType<T>,
  text: string,
): { ok: true; data: T } | { ok: false; error: string } {
  const json = parseJsonFromText(text);
  if (json === null) {
    return { ok: false, error: "JSONが見つかりませんでした。AIの回答（JSON部分）をそのまま貼り付けてください" };
  }
  const parsed = schema.safeParse(json);
  return parsed.success ? { ok: true, data: parsed.data } : { ok: false, error: describeIssues(parsed.error) };
}

/** 貼り付ける回答の最大文字数 */
export const MAX_PASTE_LENGTH = 60000;
