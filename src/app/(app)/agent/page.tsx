import type { Metadata } from "next";
import { Building2, History, ListChecks, UserRound, type LucideIcon } from "lucide-react";
import { AgentWorkspace } from "@/components/agent/agent-workspace";
import { PageHeader } from "@/components/common/page-header";
import { SampleDataNotice } from "@/components/common/sample-data-notice";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { SAMPLE_APPLICATIONS, SAMPLE_CAREER_HISTORIES, SAMPLE_SKILLS } from "@/lib/sample-data";

export const metadata: Metadata = { title: "AI転職エージェント" };

export default function AgentPage() {
  const contextItems: { label: string; value: string; icon: LucideIcon }[] = [
    { label: "プロフィール・希望条件", value: "登録済み", icon: UserRound },
    {
      label: "職歴・スキル",
      value: `${SAMPLE_CAREER_HISTORIES.length + SAMPLE_SKILLS.length}件`,
      icon: ListChecks,
    },
    { label: "求人・企業", value: `${SAMPLE_APPLICATIONS.length}件`, icon: Building2 },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="AI転職エージェント"
        description="キャリア分析から書類作成・面接対策まで、AIがあなたの転職活動を支援します"
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <AgentWorkspace />

        <aside className="hidden space-y-4 lg:block" aria-label="AIが参照する情報">
          <Card className="gap-4 py-5">
            <CardHeader className="px-5">
              <CardTitle className="text-sm">AIが参照する情報</CardTitle>
              <CardDescription className="text-xs">
                相談内容に関係する情報だけを選んでAIに渡します
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 px-5">
              <ul className="space-y-2.5">
                {contextItems.map(({ label, value, icon: Icon }) => (
                  <li key={label} className="flex items-center gap-2.5 text-sm">
                    <Icon className="size-4 text-primary" aria-hidden />
                    <span className="flex-1">{label}</span>
                    <span className="text-xs text-muted-foreground">{value}</span>
                  </li>
                ))}
              </ul>
              <SampleDataNotice className="w-full justify-center" />
            </CardContent>
          </Card>

          <Card className="gap-4 py-5">
            <CardHeader className="px-5">
              <CardTitle className="flex items-center gap-2 text-sm">
                <History className="size-4 text-primary" aria-hidden />
                相談履歴
              </CardTitle>
            </CardHeader>
            <CardContent className="px-5">
              <p className="text-xs text-muted-foreground">
                相談履歴はPhase 3から保存され、ここに表示されます。
              </p>
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}
