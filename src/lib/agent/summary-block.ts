/** 任意のAIの回答に付けてもらう「会話の要約」（長期記憶）。ブラウザ・サーバーの両方で使う */

/** 回答の末尾に付けてもらう「会話の要約」（長期記憶）の目印 */
export const SUMMARY_START = "【会話の要約】";
export const SUMMARY_END = "【会話の要約ここまで】";

/**
 * 貼り付けられた回答から「会話の要約」を取り出し、本文と分ける。
 * 目印が太字（**）や見出しになっていても認識する。要約がなければ summary は null。
 */
export function extractSummaryBlock(text: string): { answer: string; summary: string | null } {
  const start = /[#*\s]*【会話の要約】[*\s]*/g;
  let last: RegExpExecArray | null = null;
  for (let m = start.exec(text); m; m = start.exec(text)) last = m;
  if (!last) return { answer: text.trim(), summary: null };

  const after = text.slice(last.index + last[0].length);
  const endMatch = after.match(/[*\s]*【会話の要約ここまで】[*\s]*/);
  const summary = (endMatch ? after.slice(0, endMatch.index) : after).trim();
  const rest = endMatch ? after.slice(endMatch.index! + endMatch[0].length) : "";
  const answer = `${text.slice(0, last.index)}${rest}`.trim();
  return { answer: answer || text.trim(), summary: summary && summary !== "（ここに要約）" ? summary : null };
}
