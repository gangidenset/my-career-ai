"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUp, Info, LoaderCircle, Plus, ShieldCheck, Sparkles, Square } from "lucide-react";
import { AGENT_MODES, type AgentMode } from "@/components/agent/agent-modes";
import { Markdown } from "@/components/agent/markdown";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { decodeEvents } from "@/lib/agent/stream-protocol";
import { cn } from "@/lib/utils";
import type { ChatMessage, Conversation } from "@/types/domain";

const MAX_LENGTH = 4000;

type Props = {
  /** AIと相談できる状態か（ログイン済み・APIキー設定済み） */
  enabled: boolean;
  /** 相談できない理由（enabled=false のとき表示） */
  disabledReason?: string;
  /** 表示中の相談（新しい相談の場合は null） */
  conversation: Conversation | null;
};

/** AI転職エージェントの相談画面 */
export function AgentWorkspace({ enabled, disabledReason, conversation }: Props) {
  const router = useRouter();
  const [mode, setMode] = useState<AgentMode>(conversation?.mode ?? "career");
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>(conversation?.messages ?? []);
  const [streaming, setStreaming] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const pending = streaming !== null;
  const current = AGENT_MODES.find((m) => m.value === mode)!;
  const modeLocked = conversation !== null;

  useEffect(() => {
    if (messages.length > 0 || streaming) endRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [messages.length, streaming]);

  async function send() {
    const text = input.trim();
    if (!text || pending || !enabled) return;

    setError(null);
    setInput("");
    setMessages((prev) => [...prev, { id: `local-${Date.now()}`, role: "user", content: text, createdAt: new Date().toISOString() }]);
    setStreaming("");

    const controller = new AbortController();
    abortRef.current = controller;
    let conversationId = conversation?.id ?? null;
    let answer = "";
    let completed = false;

    try {
      const res = await fetch("/api/agent/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId, mode, message: text }),
        signal: controller.signal,
      });
      const contentType = res.headers.get("content-type") ?? "";
      if (!contentType.includes("ndjson") || !res.body) {
        const body = contentType.includes("json") ? ((await res.json()) as { error?: string }) : null;
        throw new Error(body?.error ?? "ログインの有効期限が切れた可能性があります。ページを再読み込みしてください");
      }

      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        const { events, rest } = decodeEvents(buffer + value);
        buffer = rest;
        for (const event of events) {
          if (event.type === "conversation") conversationId = event.id;
          else if (event.type === "text") {
            answer += event.text;
            setStreaming(answer);
          } else if (event.type === "done") completed = true;
          else if (event.type === "error") setError(event.message);
        }
      }
    } catch (e) {
      setError(
        controller.signal.aborted
          ? "回答の生成を中止しました"
          : e instanceof Error && e.message && !e.message.includes("fetch")
            ? e.message
            : "通信に失敗しました。時間をおいて再度お試しください",
      );
    } finally {
      abortRef.current = null;
      if (completed) {
        setMessages((prev) => [...prev, { id: `local-a-${Date.now()}`, role: "assistant", content: answer, createdAt: new Date().toISOString() }]);
      }
      setStreaming(null);
      if (conversationId) {
        if (conversationId !== conversation?.id) router.replace(`/agent?c=${conversationId}`, { scroll: false });
        router.refresh();
      }
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {/* 相談モード */}
      <div role="radiogroup" aria-label="相談モード" className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <div className="flex gap-2">
          {AGENT_MODES.map((m) => {
            const Icon = m.icon;
            const active = m.value === mode;
            return (
              <button
                key={m.value}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={modeLocked && !active}
                onClick={() => setMode(m.value)}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40",
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "bg-background text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="size-3.5" aria-hidden />
                {m.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 会話エリア */}
      <section aria-label="会話" className="flex min-h-[22rem] flex-col rounded-xl border bg-background">
        {conversation ? (
          <div className="flex items-center gap-2 border-b px-4 py-2.5">
            <p className="min-w-0 flex-1 truncate text-sm font-medium">{conversation.title ?? "無題の相談"}</p>
            <Button asChild variant="ghost" size="sm">
              <Link href="/agent">
                <Plus /> 新しい相談
              </Link>
            </Button>
          </div>
        ) : null}

        {messages.length === 0 && !pending ? (
          <div className="flex flex-1 flex-col items-center justify-center px-4 py-10 text-center sm:px-8">
            <span className="flex size-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-sm">
              <Sparkles className="size-6" aria-hidden />
            </span>
            <h2 className="mt-4 text-lg font-semibold text-navy">何について相談しますか？</h2>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              プロフィール・職歴・過去の相談やキャリア分析をふまえて、AIがあなた専用の提案を行います。
            </p>

            <div className="mt-6 w-full max-w-xl text-left">
              <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <current.icon className="size-3.5" aria-hidden />
                {current.label}：{current.description}
              </p>
              <ul className="grid gap-2 sm:grid-cols-2">
                {current.examples.map((example) => (
                  <li key={example}>
                    <button
                      type="button"
                      onClick={() => setInput(example)}
                      className="h-full w-full rounded-lg border bg-canvas px-3.5 py-3 text-left text-sm transition-colors outline-none hover:border-primary/40 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {example}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ) : (
          <ol className="flex-1 space-y-5 px-4 py-5 sm:px-6" data-testid="chat-messages">
            {messages.map((m) => (
              <MessageBubble key={m.id} role={m.role} content={m.content} />
            ))}
            {pending ? (
              streaming ? (
                <MessageBubble role="assistant" content={streaming} />
              ) : (
                <li className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
                  <LoaderCircle className="size-4 animate-spin text-primary" aria-hidden />
                  考えています…
                </li>
              )
            ) : null}
          </ol>
        )}
        {error ? (
          <p role="alert" className="mx-4 mb-4 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive sm:mx-6">
            {error}
          </p>
        ) : null}
        <div ref={endRef} />
      </section>

      {/* 入力欄 */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
        className="sticky bottom-20 z-10 rounded-xl border bg-background p-2 shadow-lg shadow-navy/5 md:bottom-4"
      >
        <label htmlFor="agent-input" className="sr-only">
          AIへの相談内容
        </label>
        <div className="flex items-end gap-2">
          <Textarea
            id="agent-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void send();
              }
            }}
            placeholder={`${current.label}について入力…`}
            rows={2}
            maxLength={MAX_LENGTH}
            className="max-h-40 min-h-12 resize-none border-0 shadow-none focus-visible:ring-0"
          />
          {pending ? (
            <Button
              type="button"
              size="icon"
              variant="outline"
              aria-label="回答の生成を中止"
              onClick={() => abortRef.current?.abort()}
              className="mb-1 shrink-0 rounded-full"
            >
              <Square className="size-3.5" />
            </Button>
          ) : (
            <Button
              type="submit"
              size="icon"
              disabled={!enabled || !input.trim()}
              aria-label="送信"
              title={enabled ? "送信（Ctrl / ⌘ + Enter）" : disabledReason}
              className="mb-1 shrink-0 rounded-full"
            >
              <ArrowUp />
            </Button>
          )}
        </div>
        <div className="flex flex-col gap-1 border-t px-2 pt-2 text-[11px] text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <span className="flex items-center gap-1">
            <Info className="size-3" aria-hidden />
            {enabled ? "Ctrl / ⌘ + Enter で送信 ・ AIの回答には誤りが含まれる場合があります" : disabledReason}
          </span>
          <span className="flex items-center gap-1">
            <ShieldCheck className="size-3" aria-hidden />
            応募・送信などの重要な操作はAIは行わず、必ずあなたが判断します
          </span>
        </div>
      </form>
    </div>
  );
}

function MessageBubble({ role, content }: { role: "user" | "assistant"; content: string }) {
  if (role === "user") {
    return (
      <li className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-sm whitespace-pre-wrap text-primary-foreground">
          {content}
        </div>
      </li>
    );
  }
  return (
    <li className="flex gap-3">
      <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-accent text-primary">
        <Sparkles className="size-3.5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1 pt-0.5">
        <Markdown>{content}</Markdown>
      </div>
    </li>
  );
}
