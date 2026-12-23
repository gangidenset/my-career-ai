import Anthropic from "@anthropic-ai/sdk";

/** 利用者に表示してよいメッセージを持つエラー */
export class AgentAiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AgentAiError";
  }
}

/** end_turn 以外で終了した応答の理由を、利用者向けの文章にする */
export function describeStopReason(stopReason: string | null | undefined): string {
  switch (stopReason) {
    case "refusal":
      return "この内容についてはAIが回答できませんでした。表現を変えて再度お試しください";
    case "max_tokens":
      return "回答が長くなりすぎたため途中で終了しました。範囲を絞って再度お試しください";
    case "schema_enforcement_failed":
      return "AIの回答を正しい形式で受け取れませんでした。再度お試しください";
    default:
      return "AIの回答を取得できませんでした。再度お試しください";
  }
}

/** API呼び出しの例外を、利用者向けの文章にする（APIキーなどの詳細は表示しない） */
export function describeApiError(error: unknown): string {
  if (error instanceof AgentAiError) return error.message;
  if (error instanceof Anthropic.APIError) {
    if (error.status === 401 || error.status === 403) return "AIの認証に失敗しました（ANTHROPIC_API_KEY を確認してください）";
    if (error.status === 429) return "AIの利用が集中しています。しばらく待ってから再度お試しください";
    if (error.status === 400) return "AIへのリクエストが受け付けられませんでした。内容を短くして再度お試しください";
    if (error.status && error.status >= 500) return "AIサービスが一時的に利用できません。時間をおいて再度お試しください";
  }
  if (error instanceof Error && error.name === "AbortError") return "回答の生成を中止しました";
  return "AIとの通信に失敗しました。時間をおいて再度お試しください";
}
