import Link from "next/link";
import type { Metadata } from "next";
import {
  ArrowRight,
  Building2,
  CalendarClock,
  CircleCheck,
  Circle,
  FileText,
  Handshake,
  MessageSquareText,
  Send,
  Sparkles,
  Trophy,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { PageHeader } from "@/components/common/page-header";
import { SampleDataNotice } from "@/components/common/sample-data-notice";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { computeDashboardStats, countByStage } from "@/lib/dashboard";
import { formatDate, formatDateTime, formatFullDate } from "@/lib/format";
import {
  SAMPLE_ACTIVITY_LOGS,
  SAMPLE_AI_SUGGESTIONS,
  SAMPLE_APPLICATIONS,
  SAMPLE_TASKS,
} from "@/lib/sample-data";
import { cn } from "@/lib/utils";
import type { ActivityLog, AiSuggestion } from "@/types/domain";

export const metadata: Metadata = { title: "ホーム" };

// Phase 1 では基準日をサンプルデータに合わせて固定する（Phase 6で実データ・現在時刻に置き換え）
const SAMPLE_TODAY = new Date("2026-12-23T09:00:00+09:00");

const PRIORITY_STYLE: Record<AiSuggestion["priority"], { label: string; className: string }> = {
  high: { label: "優先度 高", className: "bg-primary text-primary-foreground" },
  medium: { label: "優先度 中", className: "bg-secondary text-secondary-foreground" },
  low: { label: "優先度 低", className: "bg-muted text-muted-foreground" },
};

const ACTIVITY_ICON: Record<ActivityLog["type"], LucideIcon> = {
  application: Send,
  interview: MessageSquareText,
  document: FileText,
  ai: Sparkles,
  profile: UserRound,
};

export default function HomePage() {
  const stats = computeDashboardStats(SAMPLE_APPLICATIONS, SAMPLE_TODAY);
  const stages = countByStage(SAMPLE_APPLICATIONS);
  const total = SAMPLE_APPLICATIONS.length;

  const statCards: { label: string; value: number; icon: LucideIcon }[] = [
    { label: "登録企業", value: stats.registered, icon: Building2 },
    { label: "応募済み", value: stats.applied, icon: Send },
    { label: "選考中", value: stats.inProgress, icon: Handshake },
    { label: "面接予定", value: stats.upcomingInterviews, icon: CalendarClock },
    { label: "内定", value: stats.offered, icon: Trophy },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="ホーム"
        description={formatFullDate(SAMPLE_TODAY)}
        actions={<SampleDataNotice />}
      />

      {/* 主要指標 */}
      <section aria-label="転職活動の状況" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {statCards.map(({ label, value, icon: Icon }) => (
          <Card key={label} className="gap-2 py-4">
            <CardContent className="flex items-center justify-between px-4">
              <div>
                <p className="text-xs text-muted-foreground">{label}</p>
                <p className="mt-1 text-2xl font-bold text-navy">
                  {value}
                  <span className="ml-0.5 text-sm font-medium text-muted-foreground">件</span>
                </p>
              </div>
              <span className="flex size-9 items-center justify-center rounded-lg bg-accent text-primary">
                <Icon className="size-4" aria-hidden />
              </span>
            </CardContent>
          </Card>
        ))}
      </section>

      {/* 進捗 */}
      <Card>
        <CardHeader>
          <CardTitle>転職活動の進捗</CardTitle>
          <CardAction>
            <Button asChild variant="ghost" size="sm">
              <Link href="/jobs">
                一覧へ <ArrowRight />
              </Link>
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent className="space-y-4">
          <div
            className="flex h-3 overflow-hidden rounded-full bg-muted"
            role="img"
            aria-label={stages.map((s) => `${s.label} ${s.count}件`).join("、")}
          >
            {stages.map((s, i) =>
              s.count > 0 ? (
                <div
                  key={s.stage}
                  className={cn(
                    "h-full",
                    ["bg-primary/30", "bg-primary", "bg-navy", "bg-muted-foreground/30"][i],
                  )}
                  style={{ width: `${(s.count / total) * 100}%` }}
                />
              ) : null,
            )}
          </div>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {stages.map((s, i) => (
              <div key={s.stage} className="flex items-center gap-2">
                <span
                  className={cn(
                    "size-2.5 rounded-full",
                    ["bg-primary/30", "bg-primary", "bg-navy", "bg-muted-foreground/30"][i],
                  )}
                  aria-hidden
                />
                <dt className="text-sm text-muted-foreground">{s.label}</dt>
                <dd className="ml-auto text-sm font-semibold sm:ml-0">{s.count}件</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* AIからの提案 */}
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="size-4 text-primary" aria-hidden />
              AIからの提案
            </CardTitle>
            <CardAction>
              <Badge variant="outline">Phase 6でAIが自動生成</Badge>
            </CardAction>
          </CardHeader>
          <CardContent>
            <ol className="space-y-3">
              {SAMPLE_AI_SUGGESTIONS.map((s) => (
                <li key={s.id} className="rounded-lg border p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[11px] font-medium",
                        PRIORITY_STYLE[s.priority].className,
                      )}
                    >
                      {PRIORITY_STYLE[s.priority].label}
                    </span>
                    <p className="font-medium">{s.title}</p>
                  </div>
                  <p className="mt-1.5 text-sm text-muted-foreground">{s.reason}</p>
                </li>
              ))}
            </ol>
            <Button asChild className="mt-4 w-full sm:w-auto">
              <Link href="/agent">
                <Sparkles /> AIに相談する
              </Link>
            </Button>
          </CardContent>
        </Card>

        {/* 今日のタスク */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>今日のタスク</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-3">
              {SAMPLE_TASKS.map((task) => (
                <li key={task.id} className="flex gap-3">
                  {task.done ? (
                    <CircleCheck className="mt-0.5 size-5 shrink-0 text-success" aria-label="完了" />
                  ) : (
                    <Circle className="mt-0.5 size-5 shrink-0 text-muted-foreground/60" aria-label="未完了" />
                  )}
                  <div className="min-w-0">
                    <p className={cn("text-sm", task.done && "text-muted-foreground line-through")}>
                      {task.title}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {task.dueDate ? `期限 ${formatDate(task.dueDate)}` : "期限なし"}
                      {task.relatedCompany ? ` ・ ${task.relatedCompany}` : ""}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>

      {/* 最近の活動履歴 */}
      <Card>
        <CardHeader>
          <CardTitle>最近の活動履歴</CardTitle>
        </CardHeader>
        <CardContent>
          <ol className="relative space-y-5 border-l pl-6">
            {SAMPLE_ACTIVITY_LOGS.map((log) => {
              const Icon = ACTIVITY_ICON[log.type];
              return (
                <li key={log.id} className="relative">
                  <span className="absolute top-0 -left-[37px] flex size-6 items-center justify-center rounded-full border bg-background text-primary">
                    <Icon className="size-3" aria-hidden />
                  </span>
                  <p className="text-sm">{log.summary}</p>
                  <time dateTime={log.createdAt} className="text-xs text-muted-foreground">
                    {formatDateTime(log.createdAt)}
                  </time>
                </li>
              );
            })}
          </ol>
        </CardContent>
      </Card>
    </div>
  );
}
