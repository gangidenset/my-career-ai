/**
 * AIチャットのストリーミング応答の形式（1行1イベントのJSON）。
 * サーバー（Route Handler）とブラウザの両方で使う。
 */
export type ChatStreamEvent =
  | { type: "conversation"; id: string; title: string }
  | { type: "text"; text: string }
  | { type: "done"; messageId: string }
  | { type: "error"; message: string };

export function encodeEvent(event: ChatStreamEvent): string {
  return `${JSON.stringify(event)}\n`;
}

/** 受信したテキストの断片を行に分けてイベントにする。未完の行は buffer に残す。 */
export function decodeEvents(buffer: string): { events: ChatStreamEvent[]; rest: string } {
  const lines = buffer.split("\n");
  const rest = lines.pop() ?? "";
  const events: ChatStreamEvent[] = [];
  for (const line of lines) {
    if (!line.trim()) continue;
    try {
      events.push(JSON.parse(line) as ChatStreamEvent);
    } catch {
      // 壊れた行は無視する
    }
  }
  return { events, rest };
}
