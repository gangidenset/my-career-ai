import type { Metadata } from "next";
import Link from "next/link";
import { ActivityFeed } from "@/components/activity/activity-feed";
import { CopyButton } from "@/components/common/copy-button";
import { PageHeader } from "@/components/common/page-header";
import { SampleDataNotice } from "@/components/common/sample-data-notice";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { startOfTokyoDay, tokyoDate } from "@/lib/activity/dates";
import { computeActivityReport, formatReportText, parseReportPeriod, periodRange, REPORT_PERIODS, type ReportLog, TOTAL_LABELS } from "@/lib/activity/report";
import { buildSchedule } from "@/lib/activity/schedule";
import { getAuthContext } from "@/lib/auth";
import { countByStage } from "@/lib/dashboard";
import { getActivityOverview, listActivityLogs, sampleActivityOverview, toActivityLog } from "@/lib/data/activity-overview";
import { formatDate } from "@/lib/format";
import { SAMPLE_ACTIVITY_LOGS, SAMPLE_REPORT_LOGS } from "@/lib/sample-data";
import { cn } from "@/lib/utils";
import type { ActivityLog, ActivityType } from "@/types/domain";

export const metadata: Metadata = { title: "活動レポート" };

const TYPE_LABEL: Record<ActivityType, string> = {
  application: "応募・選考",
  interview: "面接",
  document: "書類",
  ai: "AIの活用",
  profile: "プロフィール",
  task: "タスク",
};

async function loadReport(period: ReturnType<typeof parseReportPeriod>) {
  const ctx = await getAuthContext();
  if (ctx.mode !== "authenticated") {
    const overview = sampleActivityOverview();
    const range = periodRange(period, overview.today);
    const inRange = (iso: string) => tokyoDate(iso) >= range.from && tokyoDate(iso) <= range.to;
    return { overview, range, logs: SAMPLE_REPORT_LOGS as ReportLog[], feed: SAMPLE_ACTIVITY_LOGS.filter((l) => inRange(l.createdAt)), editable: false };
  }
  const overview = await getActivityOverview(ctx.supabase);
  const range = periodRange(period, overview.today);
  const logs = await listActivityLogs(ctx.supabase, range);
  const companies = new Map(overview.applications.map((a) => [a.id, a.company.name]));
  const feed: ActivityLog[] = logs.map((l) => toActivityLog(l.row, companies));
  return { overview, range, logs, feed, editable: true };
}

export default async function ReportPage({ searchParams }: PageProps<"/activity/report">) {
  const period = parseReportPeriod((await searchParams).period);
  const periodLabel = REPORT_PERIODS.find((p) => p.value === period)!.label;
  const { overview, range, logs, feed, editable } = await loadReport(period);
  const report = computeActivityReport({ logs, tasks: overview.tasks, ...range });
  const pipeline = countByStage(overview.applications);
  const upcoming = buildSchedule({ ...overview, days: 14 }).filter((i) => i.kind !== "task" && i.day >= overview.today);
  const openTasks = overview.tasks.filter((t) => !t.done).length;
  const text = formatReportText({ report, periodLabel, pipeline, upcoming, openTasks });
  const max = Math.max(1, ...report.daily.map((d) => d.count));

  return (
    <>
      <PageHeader
        title="活動レポート"
        description={`${formatDate(startOfTokyoDay(range.from).toISOString())}〜${formatDate(startOfTokyoDay(range.to).toISOString())}の転職活動のまとめ`}
        actions={editable ? <CopyButton text={text} label="テキストでコピー" /> : <SampleDataNotice />}
      />
      <nav aria-label="期間" className="flex flex-wrap gap-2">
        {REPORT_PERIODS.map((p) => (
          <Link
            key={p.value}
            href={`/activity/report?period=${p.value}`}
            aria-current={p.value === period ? "page" : undefined}
            className={cn(
              "rounded-full border px-3 py-1 text-sm",
              p.value === period ? "border-primary bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent",
            )}
          >
            {p.label}
          </Link>
        ))}
      </nav>

      <section aria-label="期間中の活動" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5" data-testid="report-totals">
        {TOTAL_LABELS.map(({ key, label }) => (
          <Card key={key} className="gap-1 py-4">
            <CardContent className="px-4">
              <p className="text-xs text-muted-foreground">{label}</p>
              <p className="mt-1 text-2xl font-bold text-navy">
                {report.totals[key]}
                <span className="ml-0.5 text-sm font-medium text-muted-foreground">件</span>
              </p>
            </CardContent>
          </Card>
        ))}
        <Card className="gap-1 py-4">
          <CardContent className="px-4">
            <p className="text-xs text-muted-foreground">活動した日数</p>
            <p className="mt-1 text-2xl font-bold text-navy">
              {report.activeDays}
              <span className="ml-0.5 text-sm font-medium text-muted-foreground">/ {report.daily.length}日</span>
            </p>
          </CardContent>
        </Card>
      </section>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>日ごとの活動</CardTitle>
            <CardDescription>記録された操作の件数</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex h-32 items-end gap-px" role="img" aria-label={`活動のあった日 ${report.activeDays}日、最大 ${max}件`}>
              {report.daily.map((d) => (
                <div
                  key={d.day}
                  title={`${d.day}：${d.count}件`}
                  className={cn("min-w-0 flex-1 rounded-t-sm", d.count > 0 ? "bg-primary" : "bg-muted")}
                  style={{ height: d.count > 0 ? `${Math.max(8, (d.count / max) * 100)}%` : "4px" }}
                />
              ))}
            </div>
            <div className="mt-1 flex justify-between text-[11px] text-muted-foreground">
              <span>{range.from.slice(5).replace("-", "/")}</span>
              <span>{range.to.slice(5).replace("-", "/")}</span>
            </div>
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>種類別</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="space-y-2">
              {(Object.keys(TYPE_LABEL) as ActivityType[]).map((type) => (
                <div key={type} className="flex items-center justify-between text-sm">
                  <dt className="text-muted-foreground">{TYPE_LABEL[type]}</dt>
                  <dd className="font-semibold">{report.byType[type]}件</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>現在の選考状況</CardTitle>
          <CardAction>
            <Link href="/jobs" className="text-sm text-primary hover:underline">
              求人・企業管理へ
            </Link>
          </CardAction>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {pipeline.map((p) => (
              <div key={p.stage}>
                <dt className="text-xs text-muted-foreground">{p.label}</dt>
                <dd className="text-lg font-semibold">{p.count}件</dd>
              </div>
            ))}
            <div>
              <dt className="text-xs text-muted-foreground">未完了のタスク</dt>
              <dd className="text-lg font-semibold">{openTasks}件</dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>期間中の活動履歴</CardTitle>
          <CardDescription>新しい順（最大100件）</CardDescription>
        </CardHeader>
        <CardContent>
          <ActivityFeed logs={feed.slice(0, 100)} empty="この期間の活動はありません" />
        </CardContent>
      </Card>
    </>
  );
}
