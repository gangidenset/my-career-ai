"use client";

import { useState } from "react";
import { ArrowUp, Info, ShieldCheck, Sparkles } from "lucide-react";
import { AGENT_MODES, type AgentMode } from "@/components/agent/agent-modes";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

/**
 * AI転職エージェントの相談画面（UIのみ）。
 * Claude API との連携・会話の保存は Phase 3 で実装する。
 */
export function AgentWorkspace() {
  const [mode, setMode] = useState<AgentMode>("career");
  const [input, setInput] = useState("");

  const current = AGENT_MODES.find((m) => m.value === mode)!;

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
                onClick={() => setMode(m.value)}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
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

      {/* 会話エリア（現在は初期表示のみ） */}
      <section
        aria-label="会話"
        className="flex min-h-[22rem] flex-col items-center justify-center rounded-xl border bg-background px-4 py-10 text-center sm:px-8"
      >
        <span className="flex size-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-sm">
          <Sparkles className="size-6" aria-hidden />
        </span>
        <h2 className="mt-4 text-lg font-semibold text-navy">何について相談しますか？</h2>
        <p className="mt-1 max-w-md text-sm text-muted-foreground">
          プロフィール・職歴・求人情報・過去の相談履歴をふまえて、AIがあなた専用の提案を行います。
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
      </section>

      {/* 入力欄 */}
      <form
        onSubmit={(e) => e.preventDefault()}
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
            placeholder={`${current.label}について入力…`}
            rows={2}
            maxLength={4000}
            className="max-h-40 min-h-12 resize-none border-0 shadow-none focus-visible:ring-0"
          />
          <Button
            type="submit"
            size="icon"
            disabled
            aria-label="送信（Phase 3で有効になります）"
            title="Phase 3で有効になります"
            className="mb-1 shrink-0 rounded-full"
          >
            <ArrowUp />
          </Button>
        </div>
        <div className="flex flex-col gap-1 border-t px-2 pt-2 text-[11px] text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <span className="flex items-center gap-1">
            <Info className="size-3" aria-hidden />
            AIとの連携はPhase 3で有効になります
          </span>
          <span className="flex items-center gap-1">
            <ShieldCheck className="size-3" aria-hidden />
            応募・送信などの重要な操作は必ずあなたの承認後に行います
          </span>
        </div>
      </form>
    </div>
  );
}
