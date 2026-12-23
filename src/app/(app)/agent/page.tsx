import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Brain, ChevronRight, History, ListChecks, Plus, TrendingUp, UserRound, type LucideIcon } from "lucide-react";
import { AgentWorkspace } from "@/components/agent/agent-workspace";
import { ConversationList } from "@/components/agent/conversation-list";
import { RunAnalysisButton } from "@/components/agent/run-analysis-button";
import { PageHeader } from "@/components/common/page-header";
import { SampleDataNotice } from "@/components/common/sample-data-notice";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { isAiConfigured } from "@/lib/ai/config";
import { getAuthContext } from "@/lib/auth";
import { getConversation, listCareerAnalyses, listConversations } from "@/lib/data/agent";
import { getProfileBundle } from "@/lib/data/profile";
import { formatDateTime } from "@/lib/format";
import { SAMPLE_CAREER_HISTORIES, SAMPLE_SKILLS } from "@/lib/sample-data";
import { idSchema } from "@/lib/validation/profile";

export const metadata: Metadata = { title: "AI転職エージェント" };

// キャリア分析（Server Action）の実行に時間がかかるため
export const maxDuration = 300;

export default async function AgentPage({ searchParams }: PageProps<"/agent">) {
  const ctx = await getAuthContext();
  const editable = ctx.mode === "authenticated";
  // APIキーがあればアプリから Claude API を呼ぶ。なければプロンプトを任意のAIに貼り付ける方式
  const channel = isAiConfigured() ? "api" : "prompt";
  const { c } = await searchParams;

  let conversation = null;
  let conversations: Awaited<ReturnType<typeof listConversations>> = [];
  let analyses: Awaited<ReturnType<typeof listCareerAnalyses>> = [];
  let profileCount = { careers: SAMPLE_CAREER_HISTORIES.length, skills: SAMPLE_SKILLS.length };

  if (editable) {
    if (typeof c === "string") {
      const id = idSchema.safeParse(c);
      if (!id.success) notFound();
      conversation = await getConversation(ctx.supabase, id.data);
      if (!conversation) notFound();
    }
    const [convs, anas, bundle] = await Promise.all([
      listConversations(ctx.supabase),
      listCareerAnalyses(ctx.supabase, 5),
      getProfileBundle(ctx.supabase),
    ]);
    conversations = convs;
    analyses = anas;
    profileCount = { careers: bundle.careers.length, skills: bundle.skills.length };
  }

  const disabledReason = editable
    ? undefined
    : "デモモードではAIと相談できません（Supabaseを設定してログインしてください）";

  const contextItems: { label: string; value: string; icon: LucideIcon }[] = [
    { label: "職歴・学歴", value: `${profileCount.careers}件`, icon: UserRound },
    { label: "スキル・資格", value: `${profileCount.skills}件`, icon: ListChecks },
    { label: "キャリア分析", value: analyses.length > 0 ? "最新1件" : "なし", icon: TrendingUp },
    { label: "過去の相談の要約", value: `${conversations.filter((x) => x.summary).length}件`, icon: Brain },
  ];
  const latest = analyses[0];

  return (
    <div className="space-y-6">
      <PageHeader
        title="AI転職エージェント"
        description="キャリア分析から書類作成・面接対策まで、AIがあなたの転職活動を支援します"
        actions={editable ? null : <SampleDataNotice />}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <AgentWorkspace
          key={conversation?.id ?? "new"}
          enabled={editable}
          channel={channel}
          disabledReason={disabledReason}
          conversation={conversation}
        />

        <aside className="min-w-0 space-y-4" aria-label="相談履歴とキャリア分析">
          <Card className="gap-4 py-5">
            <CardHeader className="px-5">
              <CardTitle className="flex items-center gap-2 text-sm">
                <History className="size-4 text-primary" aria-hidden />
                相談履歴
              </CardTitle>
              {conversation ? (
                <CardAction>
                  <Button asChild variant="ghost" size="sm" className="h-7 px-2 text-xs">
                    <Link href="/agent">
                      <Plus /> 新規
                    </Link>
                  </Button>
                </CardAction>
              ) : null}
            </CardHeader>
            <CardContent className="max-h-80 overflow-y-auto px-5">
              <ConversationList conversations={conversations} activeId={conversation?.id ?? null} editable={editable} />
            </CardContent>
          </Card>

          <Card className="gap-4 py-5">
            <CardHeader className="px-5">
              <CardTitle className="flex items-center gap-2 text-sm">
                <TrendingUp className="size-4 text-primary" aria-hidden />
                キャリア分析
              </CardTitle>
              <CardDescription className="text-xs">
                職歴・スキル・希望条件から、強み・市場価値・適性職種・ロードマップを分析して保存します
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 px-5">
              {latest ? (
                <Link
                  href={`/agent/analyses/${latest.id}`}
                  className="block rounded-lg border p-3 transition-colors hover:bg-muted/60"
                >
                  <p className="text-xs text-muted-foreground">最新：{formatDateTime(latest.createdAt)}</p>
                  <p className="mt-1 line-clamp-3 text-sm">{latest.summary}</p>
                  <p className="mt-2 flex items-center text-xs font-medium text-primary">
                    結果を見る <ChevronRight className="size-3.5" aria-hidden />
                  </p>
                </Link>
              ) : null}
              <RunAnalysisButton enabled={editable} channel={channel} label={latest ? "最新の情報で再分析" : "キャリア分析を実行"} />
              {analyses.length > 1 ? (
                <ul className="space-y-1 border-t pt-3 text-xs">
                  {analyses.slice(1).map((a) => (
                    <li key={a.id}>
                      <Link href={`/agent/analyses/${a.id}`} className="text-muted-foreground hover:text-foreground">
                        {formatDateTime(a.createdAt)} の分析
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : null}
            </CardContent>
          </Card>

          <Card className="gap-4 py-5">
            <CardHeader className="px-5">
              <CardTitle className="text-sm">AIが参照する情報</CardTitle>
              <CardDescription className="text-xs">
                相談内容に関係する情報だけを選んでAIに渡します。氏名・連絡先は送りません
              </CardDescription>
            </CardHeader>
            <CardContent className="px-5">
              <ul className="space-y-2.5">
                {contextItems.map(({ label, value, icon: Icon }) => (
                  <li key={label} className="flex items-center gap-2.5 text-sm">
                    <Icon className="size-4 text-primary" aria-hidden />
                    <span className="flex-1">{label}</span>
                    <span className="text-xs text-muted-foreground">{value}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}
