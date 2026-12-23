/** 活動管理で使う日付の計算。日付は日本時間の「YYYY-MM-DD」で扱う */

const TOKYO_DATE = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit" });

/** 日時（Date か ISO 文字列）を日本時間の日付（YYYY-MM-DD）にする */
export function tokyoDate(value: Date | string): string {
  return TOKYO_DATE.format(typeof value === "string" ? new Date(value) : value);
}

/** YYYY-MM-DD に日数を足す */
export function addDays(day: string, days: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** from から to までの日数（to が後なら正） */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** その日の日本時間 0:00 */
export function startOfTokyoDay(day: string): Date {
  return new Date(`${day}T00:00:00+09:00`);
}

/** 「今日」「明日」「3日後」「2日超過」のような相対表示 */
export function relativeDayLabel(day: string, today: string): string {
  const diff = daysBetween(today, day);
  if (diff === 0) return "今日";
  if (diff === 1) return "明日";
  if (diff > 1) return `${diff}日後`;
  return `${-diff}日超過`;
}
