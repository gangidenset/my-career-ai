/**
 * 過去の相談（要約）から、今回の相談内容に関係するものを選ぶ。
 * 日本語は単語の区切りがないため、文字の2-gram の重なりで関連度を測る（形態素解析なしの簡易検索）。
 * 保存した全履歴を毎回AIに送らず、関係する一部だけを渡してAPI利用料金を抑える（仕様書 4-2）。
 */

function normalize(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]+/gu, "");
}

export function bigrams(text: string): Set<string> {
  const s = normalize(text);
  const result = new Set<string>();
  for (let i = 0; i < s.length - 1; i++) result.add(s.slice(i, i + 2));
  return result;
}

/** query の2-gramのうち、document に含まれる割合（0〜1） */
export function relevanceScore(query: string, document: string): number {
  const q = bigrams(query);
  if (q.size === 0) return 0;
  const d = bigrams(document);
  let hit = 0;
  for (const g of q) if (d.has(g)) hit++;
  return hit / q.size;
}

export type RankableItem = { id: string; text: string; updatedAt: string };

/**
 * 関連度の高いもの（しきい値以上）を最大 relevantLimit 件、
 * それに加えて直近のものを最大 recentLimit 件選ぶ（重複なし・新しい順）。
 */
export function selectRelevant<T extends RankableItem>(
  query: string,
  items: T[],
  { relevantLimit = 3, recentLimit = 2, threshold = 0.15 } = {},
): T[] {
  const byRecent = [...items].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const relevant = items
    .map((item) => ({ item, score: relevanceScore(query, item.text) }))
    .filter((x) => x.score >= threshold)
    .sort((a, b) => b.score - a.score || b.item.updatedAt.localeCompare(a.item.updatedAt))
    .slice(0, relevantLimit)
    .map((x) => x.item);

  const chosen = new Map<string, T>(relevant.map((item) => [item.id, item]));
  for (const item of byRecent) {
    if (chosen.size >= relevant.length + recentLimit) break;
    if (!chosen.has(item.id)) chosen.set(item.id, item);
  }
  return [...chosen.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}
