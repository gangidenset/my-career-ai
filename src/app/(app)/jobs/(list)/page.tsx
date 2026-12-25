import Link from "next/link";
import type { Metadata } from "next";
import { CalendarClock, ChevronRight, MapPin, Plus, Search, Wallet } from "lucide-react";
import { PageHeader } from "@/components/common/page-header";
import { SampleDataNotice } from "@/components/common/sample-data-notice";
import { MatchScore } from "@/components/jobs/match-score";
import { StatusBadge } from "@/components/jobs/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getAuthContext } from "@/lib/auth";
import {
  getStatusMeta,
  isStatusStage,
  STATUS_STAGES,
  type StatusStage,
} from "@/lib/constants/application-status";
import { formatDateTime, formatSalaryRange } from "@/lib/format";
import { listApplications } from "@/lib/data/jobs";
import { SAMPLE_APPLICATIONS } from "@/lib/sample-data";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "求人・企業管理" };

export default async function JobsPage({ searchParams }: PageProps<"/jobs">) {
  const ctx = await getAuthContext();
  const editable = ctx.mode === "authenticated";
  const { stage: rawStage } = await searchParams;
  const stage: StatusStage | null = isStatusStage(rawStage) ? rawStage : null;

  // ログイン時は実データ、デモモードはサンプル
  const all = editable ? await listApplications(ctx.supabase) : SAMPLE_APPLICATIONS;
  const applications = stage ? all.filter((a) => getStatusMeta(a.status).stage === stage) : all;

  const filters = [
    { value: null, label: "すべて", count: all.length },
    ...STATUS_STAGES.map((s) => ({
      value: s.value,
      label: s.label,
      count: all.filter((a) => getStatusMeta(a.status).stage === s.value).length,
    })),
  ];
  const demoTitle = "デモモードでは登録できません";

  return (
    <div className="space-y-6">
      <PageHeader
        title="求人・企業管理"
        description="求人情報と選考状況を一元管理します"
        actions={
          editable ? (
            <>
              <Button asChild>
                <Link href="/jobs/new">
                  <Plus /> 求人を登録
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/jobs/search">
                  <Search /> AI求人検索
                </Link>
              </Button>
            </>
          ) : (
            <>
              <Button disabled title={demoTitle}>
                <Plus /> 求人を登録
              </Button>
              <Button variant="outline" disabled title={demoTitle}>
                <Search /> AI求人検索
              </Button>
            </>
          )
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <nav aria-label="選考段階で絞り込み" className="scrollbar-none -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <ul className="flex gap-2">
            {filters.map((f) => {
              const active = f.value === stage;
              return (
                <li key={f.label}>
                  <Link
                    href={f.value ? `/jobs?stage=${f.value}` : "/jobs"}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm whitespace-nowrap transition-colors",
                      active
                        ? "border-primary bg-primary text-primary-foreground"
                        : "bg-background text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {f.label}
                    <span className={cn("text-xs", active ? "opacity-80" : "opacity-60")}>{f.count}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        {editable ? null : <SampleDataNotice />}
      </div>

      {applications.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            {all.length === 0 ? "まだ応募先はありません。「求人を登録」または「AI求人検索」から追加してください" : "該当する企業はありません"}
          </CardContent>
        </Card>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" data-testid="application-list">
          {applications.map((app) => (
            <li key={app.id}>
              <Link href={`/jobs/${app.id}`} className="group block h-full">
                <Card className="h-full gap-4 py-5 transition-shadow group-hover:shadow-md group-focus-visible:ring-2 group-focus-visible:ring-ring">
                  <CardContent className="flex h-full flex-col gap-3 px-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-xs text-muted-foreground">{app.company.industry ?? "業界未登録"}</p>
                        <h2 className="mt-0.5 font-semibold text-navy">{app.company.name}</h2>
                        <p className="mt-0.5 text-sm">{app.posting?.title ?? "求人未登録"}</p>
                      </div>
                      <StatusBadge status={app.status} />
                    </div>
                    <ul className="space-y-1 text-sm text-muted-foreground">
                      <li className="flex items-center gap-2">
                        <MapPin className="size-3.5 shrink-0" aria-hidden />
                        <span className="truncate">{app.posting?.location ?? "勤務地未登録"}</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <Wallet className="size-3.5 shrink-0" aria-hidden />
                        {formatSalaryRange(app.posting?.salaryMin ?? null, app.posting?.salaryMax ?? null)}
                      </li>
                    </ul>
                    <div className="mt-auto flex items-center justify-between gap-2 border-t pt-3">
                      {app.nextEvent ? (
                        <span className="flex items-center gap-1.5 text-xs font-medium text-primary">
                          <CalendarClock className="size-3.5" aria-hidden />
                          {app.nextEvent.label} {formatDateTime(app.nextEvent.date)}
                        </span>
                      ) : (
                        <MatchScore score={app.matchScore} />
                      )}
                      <ChevronRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden />
                    </div>
                  </CardContent>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
