import "server-only";

import Anthropic from "@anthropic-ai/sdk";

/**
 * 使用モデル。Claude Opus 5.6 はAPI側で30日間のデータ保持が必要（ゼロデータ保持の組織では利用不可）。
 */
export const AI_MODEL = "claude-opus-5-6";

/** APIキーはサーバー側の環境変数でのみ扱う。未設定なら null（AI機能を無効化） */
export function createAnthropicClient(): Anthropic | null {
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) return null;
  return new Anthropic({ apiKey });
}

export function isAiConfigured(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY?.trim());
}
