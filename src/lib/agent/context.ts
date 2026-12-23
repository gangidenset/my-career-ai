import { redactContactInfo } from "@/lib/ai/redact";
import type { CareerAnalysisResult } from "@/lib/agent/career-analysis";
import type { ProfileBundle } from "@/types/domain";

/**
 * AIに渡す情報の組み立て（仕様書 4-1「保存済みのプロフィールを参照する」）。
 * - 氏名は送らない（分析に不要なため。AIに送る情報の最小化）
 * - 連絡先情報は伏せ字にする
 * - 長すぎる記述は切り詰めて、送信量（料金）を抑える
 */

const LIMITS = {
  careers: 30,
  careerDescription: 800,
  skills: 100,
  reason: 1500,
  summary: 1200,
  feedback: 800,
};

function clip(text: string | null | undefined, max: number): string {
  if (!text) return "";
  const t = text.trim();
  return t.length > max ? `${t.slice(0, max)}…` : t;
}

const orNone = (v: string | null | undefined) => (v && v.trim() ? v.trim() : "未登録");

function period(start: string | null, end: string | null, isCurrent: boolean): string {
  return `${start ?? "時期不明"}〜${isCurrent ? "現在" : (end ?? "")}`;
}

/** プロフィール・職歴・スキル・希望条件をテキストにする（氏名は含めない） */
export function formatProfileContext(bundle: Pick<ProfileBundle, "profile" | "careers" | "skills">): string {
  const p = bundle.profile;
  const lines: string[] = ["## 基本情報"];
  lines.push(`- 年齢：${p.age !== null ? `${p.age}歳` : "未登録"}`);
  lines.push(`- 居住地：${orNone(p.location)}`);

  lines.push("", "## 希望条件");
  lines.push(`- 希望職種：${p.desiredJobTypes.join("、") || "未登録"}`);
  lines.push(`- 希望勤務地：${p.desiredLocations.join("、") || "未登録"}`);
  const salary =
    p.desiredSalaryMin === null && p.desiredSalaryMax === null
      ? "未登録"
      : `${p.desiredSalaryMin ?? "?"}〜${p.desiredSalaryMax ?? "?"}万円`;
  lines.push(`- 希望年収：${salary}`);
  lines.push(`- 転職理由：${clip(p.jobChangeReason, LIMITS.reason) || "未登録"}`);
  lines.push(`- 重視する条件（優先順）：${p.priorities.join(" > ") || "未登録"}`);

  const works = bundle.careers.filter((c) => c.kind === "work").slice(0, LIMITS.careers);
  const educations = bundle.careers.filter((c) => c.kind === "education").slice(0, LIMITS.careers);
  lines.push("", "## 職歴");
  if (works.length === 0) lines.push("- 未登録");
  for (const c of works) {
    lines.push(`- ${period(c.startDate, c.endDate, c.isCurrent)} ${c.organization}${c.title ? `／${c.title}` : ""}`);
    const desc = clip(c.description, LIMITS.careerDescription);
    if (desc) lines.push(`  ${desc.replace(/\n+/g, "\n  ")}`);
  }
  lines.push("", "## 学歴");
  if (educations.length === 0) lines.push("- 未登録");
  for (const c of educations) {
    lines.push(`- ${period(c.startDate, c.endDate, c.isCurrent)} ${c.organization}${c.title ? `／${c.title}` : ""}`);
  }

  const skills = bundle.skills.filter((s) => s.category === "skill").slice(0, LIMITS.skills);
  const certs = bundle.skills.filter((s) => s.category === "certification").slice(0, LIMITS.skills);
  lines.push("", "## 技術スキル");
  lines.push(
    skills.length === 0
      ? "- 未登録"
      : skills
          .map((s) => `- ${s.name}${s.years !== null ? `（${s.years}年）` : ""}${s.level !== null ? `［習熟度${s.level}/5］` : ""}`)
          .join("\n"),
  );
  lines.push("", "## 保有資格");
  lines.push(certs.length === 0 ? "- 未登録" : certs.map((s) => `- ${s.name}`).join("\n"));

  return redactContactInfo(lines.join("\n")).text;
}

export type AnalysisForContext = {
  createdAt: string;
  result: CareerAnalysisResult;
  userRating: number | null;
  userFeedback: string | null;
};

/** 直近のキャリア分析を要点だけにまとめる（全文は送らない） */
export function formatAnalysisContext(a: AnalysisForContext): string {
  const r = a.result;
  const lines = [
    `## 前回のキャリア分析（${a.createdAt.slice(0, 10)}）`,
    `- 要約：${r.summary}`,
    `- 強み：${r.strengths.map((s) => s.title).join("、")}`,
    `- 弱み：${r.weaknesses.map((s) => s.title).join("、")}`,
    `- 適性職種：${r.suitableRoles.map((s) => s.role).join("、")}`,
    `- 次の行動：${r.nextActions.slice(0, 5).join(" / ")}`,
  ];
  if (a.userRating !== null) lines.push(`- 本人の評価：${a.userRating}/5`);
  if (a.userFeedback) lines.push(`- 本人のコメント・修正：${clip(a.userFeedback, LIMITS.feedback)}`);
  return lines.join("\n");
}

export type PastConversation = { id: string; title: string | null; summary: string; updatedAt: string };

export function formatPastConversations(items: PastConversation[]): string {
  if (items.length === 0) return "";
  return [
    "## 過去の相談の要約（関連するもの）",
    ...items.map((c) => `- ${c.updatedAt.slice(0, 10)}「${c.title ?? "無題"}」：${clip(c.summary, LIMITS.summary)}`),
  ].join("\n");
}

/** AIに渡す参照情報全体 */
export function buildAgentContext({
  bundle,
  analysis,
  pastConversations,
  currentSummary,
  jobs = "",
}: {
  bundle: Pick<ProfileBundle, "profile" | "careers" | "skills">;
  analysis: AnalysisForContext | null;
  pastConversations: PastConversation[];
  currentSummary: string | null;
  /** 登録している応募先の要点（formatApplicationsContext の結果） */
  jobs?: string;
}): string {
  const sections = [`<profile>\n${formatProfileContext(bundle)}\n</profile>`];
  if (jobs) sections.push(`<jobs>\n${jobs}\n</jobs>`);
  const memory = [
    analysis ? formatAnalysisContext(analysis) : "",
    formatPastConversations(pastConversations),
    currentSummary ? `## この相談のこれまでの要約\n${clip(currentSummary, LIMITS.summary * 2)}` : "",
  ].filter(Boolean);
  if (memory.length > 0) sections.push(`<memory>\n${redactContactInfo(memory.join("\n\n")).text}\n</memory>`);
  return sections.join("\n\n");
}

export type HistoryMessage = { role: "user" | "assistant"; content: string };

/**
 * 会話履歴をAPIに渡す形にする。
 * - 直近 maxMessages 件だけを送る（それより前は要約で補う）
 * - 先頭は user にする、同じ役割が連続する場合は結合する（中断した応答などへの対策）
 * - 連絡先情報は伏せ字にする（保存されている原文は変更しない）
 */
export function buildMessageHistory(messages: HistoryMessage[], maxMessages = 20): HistoryMessage[] {
  const recent = messages.slice(-maxMessages);
  while (recent.length > 0 && recent[0].role !== "user") recent.shift();

  const merged: HistoryMessage[] = [];
  for (const m of recent) {
    const content = redactContactInfo(m.content).text;
    const last = merged[merged.length - 1];
    if (last && last.role === m.role) last.content = `${last.content}\n\n${content}`;
    else merged.push({ role: m.role, content });
  }
  return merged;
}
