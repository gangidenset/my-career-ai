import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ArrowLeft, Building2, CalendarClock, Sparkles } from "lucide-react";
import { ComingSoonButton } from "@/components/common/coming-soon";
import { SampleDataNotice } from "@/components/common/sample-data-notice";
import { MatchScore } from "@/components/jobs/match-score";
import { StatusBadge } from "@/components/jobs/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { APPLICATION_STATUSES } from "@/lib/constants/application-status";
import { formatDateTime, formatSalaryRange } from "@/lib/format";
import { getSampleApplication } from "@/lib/sample-data";
import { cn } from "@/lib/utils";

export async function generateMetadata({ params }: PageProps<"/jobs/[id]">): Promise<Metadata> {
  const { id } = await params;
  const app = getSampleApplication(id);
  return { title: app ? app.company.name : "企業が見つかりません" };
}

function InfoRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 py-3 sm:grid-cols-[10rem_1fr] sm:gap-4">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-sm">{children}</dd>
    </div>
  );
}

function Placeholder({ phase, children }: { phase: number; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed bg-muted/40 p-6 text-center text-sm text-muted-foreground">
      <p>{children}</p>
      <Badge variant="outline" className="mt-3">
        Phase {phase}で実装予定
      </Badge>
    </div>
  );
}

export default async function JobDetailPage({ params }: PageProps<"/jobs/[id]">) {
  const { id } = await params;
  const app = getSampleApplication(id);
  if (!app) notFound();

  // 選考の進み具合（終了ステータスは除く）
  const flow = APPLICATION_STATUSES.filter((s) => s.stage !== "closed");
  const currentIndex = flow.findIndex((s) => s.value === app.status);

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link href="/jobs">
          <ArrowLeft /> 求人・企業一覧
        </Link>
      </Button>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-4">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-accent text-primary">
            <Building2 className="size-6" aria-hidden />
          </span>
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">{app.company.industry}</p>
            <h1 className="text-xl font-bold text-navy sm:text-2xl">{app.company.name}</h1>
            <p className="text-sm">{app.posting.title}</p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <StatusBadge status={app.status} />
              <MatchScore score={app.matchScore} />
            </div>
          </div>
        </div>
        <SampleDataNotice />
      </div>

      {app.nextEvent ? (
        <Card className="flex-row items-center gap-3 border-primary/30 bg-accent/60 px-5 py-4">
          <CalendarClock className="size-5 text-primary" aria-hidden />
          <p className="text-sm">
            <span className="font-semibold">{app.nextEvent.label}</span>
            <span className="ml-2">{formatDateTime(app.nextEvent.date)}</span>
          </p>
        </Card>
      ) : null}

      {/* 選考ステップ */}
      <Card>
        <CardHeader>
          <CardTitle>選考状況</CardTitle>
          <CardDescription>ステータスの変更はPhase 4で実装予定です</CardDescription>
        </CardHeader>
        <CardContent>
          <ol className="flex gap-1 overflow-x-auto pb-1">
            {flow.map((s, i) => (
              <li key={s.value} className="min-w-20 flex-1">
                <div
                  className={cn(
                    "h-1.5 rounded-full",
                    i <= currentIndex ? "bg-primary" : "bg-muted",
                  )}
                />
                <p
                  className={cn(
                    "mt-2 text-[11px] whitespace-nowrap",
                    i === currentIndex ? "font-semibold text-primary" : "text-muted-foreground",
                  )}
                >
                  {s.label}
                </p>
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>

      <Tabs defaultValue="posting">
        <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <TabsList>
            <TabsTrigger value="posting">求人情報</TabsTrigger>
            <TabsTrigger value="company">企業研究</TabsTrigger>
            <TabsTrigger value="analysis">AI分析</TabsTrigger>
            <TabsTrigger value="interviews">面接・履歴</TabsTrigger>
            <TabsTrigger value="memo">メモ</TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="posting">
          <Card>
            <CardContent>
              <dl className="divide-y">
                <InfoRow label="求人タイトル">{app.posting.title}</InfoRow>
                <InfoRow label="勤務地">{app.posting.location}</InfoRow>
                <InfoRow label="年収">
                  {formatSalaryRange(app.posting.salaryMin, app.posting.salaryMax)}
                </InfoRow>
                <InfoRow label="雇用形態">{app.posting.employmentType}</InfoRow>
                <InfoRow label="リモートワーク">{app.posting.remotePolicy}</InfoRow>
                <InfoRow label="必須スキル">
                  <div className="flex flex-wrap gap-1.5">
                    {app.posting.requiredSkills.map((s) => (
                      <Badge key={s} variant="secondary">{s}</Badge>
                    ))}
                  </div>
                </InfoRow>
                <InfoRow label="歓迎スキル">
                  <div className="flex flex-wrap gap-1.5">
                    {app.posting.preferredSkills.map((s) => (
                      <Badge key={s} variant="outline">{s}</Badge>
                    ))}
                  </div>
                </InfoRow>
                <InfoRow label="出典">{app.posting.source}</InfoRow>
              </dl>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="company">
          <Card>
            <CardHeader>
              <CardTitle>企業概要</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm leading-relaxed">{app.company.overview}</p>
              <Placeholder phase={4}>
                事業内容・企業文化・求人との整合性などの企業研究は、AIが公開情報をもとに作成します。
              </Placeholder>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="analysis">
          <Card>
            <CardContent className="space-y-4">
              <Placeholder phase={4}>
                経歴との適合度、必須スキルとの比較、メリット・デメリット、応募優先度をAIが分析します。
              </Placeholder>
              <div className="flex justify-center">
                <ComingSoonButton phase={4} variant="default">
                  <Sparkles /> AIで求人を分析
                </ComingSoonButton>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="interviews">
          <Card>
            <CardContent>
              <Placeholder phase={5}>
                面接日時・質問・回答・振り返りを記録し、AIが次の面接に向けた改善点を提示します。
              </Placeholder>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="memo">
          <Card>
            <CardContent>
              {app.memo ? (
                <p className="text-sm leading-relaxed whitespace-pre-wrap">{app.memo}</p>
              ) : (
                <p className="text-sm text-muted-foreground">メモはまだありません</p>
              )}
              <p className="mt-4 text-xs text-muted-foreground">メモの編集はPhase 4で実装予定です</p>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
