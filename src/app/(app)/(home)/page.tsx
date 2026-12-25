import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, Building2, CalendarClock, Handshake, Send, Sparkles, Trophy, type LucideIcon } from "lucide-react";
import { ActivityFeed } from "@/components/activity/activity-feed";
import { ScheduleList } from "@/components/activity/schedule-list";
import { SuggestionGenerateButton, SuggestionList } from "@/components/activity/suggestions";
import { AddTaskDialog, TaskList } from "@/components/activity/task-list";
import { PageHeader } from "@/components/common/page-header";
import { SampleDataNotice } from "@/components/common/sample-data-notice";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { startOfTokyoDay } from "@/lib/activity/dates";
import { buildSchedule } from "@/lib/activity/schedule";
import { pickTodayTasks } from "@/lib/activity/tasks";
import { computeDashboardStats, countByStage } from "@/lib/dashboard";
import { applicationOptions, loadActivityOverview } from "@/lib/data/activity-overview";
import { formatFullDate } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "ホーム" };

const STAGE_COLORS = ["bg-primary/30", "bg-primary", "bg-navy", "bg-muted-foreground/30"];
/** ホームに出す予定の期間 */
const SCHEDULE_DAYS = 7;

export default async function HomePage() {
  const { overview, editable } = await loadActivityOverview();
  const { applications, tasks, interviews, today, recent, suggestions } = overview;
  const stats = computeDashboardStats(applications, new Date(overview.now));
  const stages = countByStage(applications);
  const total = applications.length;
  const todayTasks = pickTodayTasks(tasks, today);
  const schedule = buildSchedule({ applications, interviews, tasks, today, days: SCHEDULE_DAYS }).filter((i) => i.kind !== "task" || i.overdue || i.day >= today);
  const options = applicationOptions(applications);

  const statCards: { label: string; value: number; icon: LucideIcon }[] = [
    { label: "登録企業", value: stats.registered, icon: Building2 },
    { label: "応募済み", value: stats.applied, icon: Send },
    { label: "選考中", value: stats.inProgress, icon: Handshake },
    { label: "面接予定", value: stats.upcomingInterviews, icon: CalendarClock },
    { label: "内定", value: stats.offered, icon: Trophy },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="ホーム" description={formatFullDate(startOfTokyoDay(today))} actions={editable ? null : <SampleDataNotice />} />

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
          {total === 0 ? (
            <p className="text-sm text-muted-foreground">
              まだ応募先が登録されていません。
              <Link href="/jobs/new" className="text-primary hover:underline">
                求人を登録
              </Link>
              するか、
              <Link href="/jobs/search" className="text-primary hover:underline">
                AIで求人を探す
              </Link>
              ところから始めましょう。
            </p>
          ) : (
            <>
              <div className="flex h-3 overflow-hidden rounded-full bg-muted" role="img" aria-label={stages.map((s) => `${s.label} ${s.count}件`).join("、")}>
                {stages.map((s, i) =>
                  s.count > 0 ? <div key={s.stage} className={cn("h-full", STAGE_COLORS[i])} style={{ width: `${(s.count / total) * 100}%` }} /> : null,
                )}
              </div>
              <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {stages.map((s, i) => (
                  <div key={s.stage} className="flex items-center gap-2">
                    <span className={cn("size-2.5 rounded-full", STAGE_COLORS[i])} aria-hidden />
                    <dt className="text-sm text-muted-foreground">{s.label}</dt>
                    <dd className="ml-auto text-sm font-semibold sm:ml-0">{s.count}件</dd>
                  </div>
                ))}
              </dl>
            </>
          )}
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
            <CardDescription>保存した情報をもとに、次にやることを優先順位つきで提案します</CardDescription>
            <CardAction>
              <SuggestionGenerateButton hasSuggestions={Boolean(suggestions?.items.length)} enabled={editable} />
            </CardAction>
          </CardHeader>
          <CardContent>
            <SuggestionList suggestions={suggestions} editable={editable} today={today} taskTitles={tasks.map((t) => t.title)} />
          </CardContent>
        </Card>

        {/* 今日のタスク */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>{todayTasks.mode === "today" ? "今日のタスク" : "近日のタスク"}</CardTitle>
            <CardAction>
              <Button asChild variant="ghost" size="sm">
                <Link href="/activity/tasks">
                  すべて <ArrowRight />
                </Link>
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent className="space-y-4">
            <TaskList tasks={todayTasks.tasks} today={today} editable={editable} compact empty="未完了のタスクはありません" />
            <AddTaskDialog applications={options} enabled={editable} />
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* 今後の予定 */}
        <Card>
          <CardHeader>
            <CardTitle>今後の予定</CardTitle>
            <CardDescription>{SCHEDULE_DAYS}日間の面接・回答期限・タスクの期限</CardDescription>
            <CardAction>
              <Button asChild variant="ghost" size="sm">
                <Link href="/activity/schedule">
                  スケジュール <ArrowRight />
                </Link>
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent>
            <ScheduleList items={schedule} today={today} empty={`${SCHEDULE_DAYS}日以内の予定はありません`} />
          </CardContent>
        </Card>

        {/* 最近の活動履歴 */}
        <Card>
          <CardHeader>
            <CardTitle>最近の活動履歴</CardTitle>
            <CardAction>
              <Button asChild variant="ghost" size="sm">
                <Link href="/activity/report">
                  活動レポート <ArrowRight />
                </Link>
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent>
            <ActivityFeed logs={recent} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
