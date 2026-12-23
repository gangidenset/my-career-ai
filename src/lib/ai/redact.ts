/**
 * AIに送信する前に、分析に不要な連絡先情報を伏せ字にする（送信情報の最小化）。
 * 氏名・経歴など分析に必要な情報は残す。
 */
const PATTERNS: { label: string; pattern: RegExp }[] = [
  { label: "メールアドレス", pattern: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g },
  // 電話番号（固定・携帯・国際表記）
  {
    label: "電話番号",
    pattern: /(?<![\d-])(?:\+81[-\s]?|0)\d{1,4}[-－ー\s(（]?\d{1,4}[-－ー\s)）]?\d{3,4}(?!\d)/g,
  },
  // 郵便番号（〒123-4567 / 123-4567）。電話番号の一部に一致しないよう、電話番号の後に処理し前後の数字・ハイフンを除外する
  { label: "郵便番号", pattern: /(?<![\d\-－ー])〒?\s?\d{3}[-－ー]\d{4}(?![\d\-－ー])/g },
  { label: "URL", pattern: /https?:\/\/[^\s)）]+/g },
];

export function redactContactInfo(text: string): { text: string; redactedCount: number } {
  let redactedCount = 0;
  let result = text;
  for (const { label, pattern } of PATTERNS) {
    result = result.replace(pattern, () => {
      redactedCount += 1;
      return `[${label}]`;
    });
  }
  return { text: result, redactedCount };
}
