import type { Metadata } from "next";
import Link from "next/link";
import { ScheduleList } from "@/components/activity/schedule-list";
import { PageHeader } from "@/components/common/page-header";
import { SampleDataNotice } from "@/components/common/sample-data-notice";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { buildSchedule } from "@/lib/activity/schedule";
import { loadActivityOverview } from "@/lib/data/activity-overview";

export const metadata: Metadata = { title: "スケジュール" };

const UPCOMING_DAYS = 60;
const PAST_DAYS = 30;

export default async function SchedulePage() {
  const { overview, editable } = await loadActivityOverview();
  const { applications, interviews, tasks, today } = overview;
  const all = buildSchedule({ applications, interviews, tasks, today, days: UPCOMING_DAYS, pastDays: PAST_DAYS });
  const upcoming = all.filter((i) => i.day >= today || i.overdue);
  const past = all.filter((i) => i.day < today && !i.overdue).reverse();
  const appMap = new Map(applications.map((a) => [a.id, a]));
  const undated = interviews.filter((i) => !i.scheduledAt && appMap.has(i.applicationId));

  return (
    <>
      <PageHeader
        title="スケジュール"
        description="面接・回答期限・タスクの期限をまとめて表示します。面接は応募先の画面で、タスクはタスク画面で登録します。"
        actions={editable ? null : <SampleDataNotice />}
      />
      <Card>
        <CardHeader>
          <CardTitle>今後の予定</CardTitle>
          <CardDescription>今日から{UPCOMING_DAYS}日間（期限切れのタスクを含む）</CardDescription>
        </CardHeader>
        <CardContent>
          <ScheduleList items={upcoming} today={today} empty="今後の予定はありません" />
        </CardContent>
      </Card>
      {undated.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>日時未定の面接</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2 text-sm">
              {undated.map((i) => (
                <li key={i.id}>
                  <Link href={`/jobs/${i.applicationId}/interviews/${i.id}`} className="text-primary hover:underline">
                    {appMap.get(i.applicationId)!.company.name}：{i.stageLabel}
                  </Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}
      <Card>
        <CardHeader>
          <CardTitle>過去の予定</CardTitle>
          <CardDescription>直近{PAST_DAYS}日間</CardDescription>
        </CardHeader>
        <CardContent>
          {past.length > 0 ? (
            <details>
              <summary className="cursor-pointer text-sm text-primary">表示する（{past.length}件）</summary>
              <div className="mt-3">
                <ScheduleList items={past} today={today} />
              </div>
            </details>
          ) : (
            <p className="text-sm text-muted-foreground">過去の予定はありません</p>
          )}
        </CardContent>
      </Card>
    </>
  );
}
