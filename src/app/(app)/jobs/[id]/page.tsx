import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ArrowLeft, Building2, CalendarClock, ExternalLink, Sparkles } from "lucide-react";
import { SampleDataNotice } from "@/components/common/sample-data-notice";
import { CompanyResearchView, JobAnalysisView } from "@/components/jobs/analysis-views";
import {
  AddInterviewDialog,
  CompanyResearchDialog,
  DeleteApplicationButton,
  EditPostingDialog,
  InterviewList,
  JobAnalysisDialog,
  MemoForm,
  StatusForm,
} from "@/components/jobs/application-forms";
import { InterviewAnalysisHistory } from "@/components/interviews/analysis-history";
import { MatchScore } from "@/components/jobs/match-score";
import { DraftList, NewDraftButton } from "@/components/writing/draft-list";
import { StatusBadge } from "@/components/jobs/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getAuthContext } from "@/lib/auth";
import { APPLICATION_STATUSES } from "@/lib/constants/application-status";
import { type InterviewAnalysisItem, listInterviewAnalyses } from "@/lib/data/interviews";
import { type ApplicationDetail, getApplicationDetail, interviewStageLabel } from "@/lib/data/jobs";
import { type DraftSummary, listDrafts } from "@/lib/data/writing";
import { formatDate, formatDateTime, formatSalaryRange } from "@/lib/format";
import { getSampleApplication } from "@/lib/sample-data";
import { idSchema } from "@/lib/validation/profile";
import { isHttpUrl, isoToLocalDateTime } from "@/lib/validation/jobs";
import { cn } from "@/lib/utils";

/** ログイン時は実データ、デモモードはサンプルを返す */
type Detail = { app: ApplicationDetail; editable: boolean; drafts: DraftSummary[]; interviewAnalyses: InterviewAnalysisItem[] };

async function loadDetail(id: string): Promise<Detail | null> {
  const ctx = await getAuthContext();
  if (ctx.mode === "authenticated") {
    if (!idSchema.safeParse(id).success) return null;
    const app = await getApplicationDetail(ctx.supabase, id);
    if (!app) return null;
    const [drafts, interviewAnalyses] = await Promise.all([
      listDrafts(ctx.supabase, { applicationId: id }),
      listInterviewAnalyses(ctx.supabase, id),
    ]);
    return { app, editable: true, drafts, interviewAnalyses };
  }
  const sample = getSampleApplication(id);
  if (!sample) return null;
  return {
    app: { ...sample, interviews: [], jobAnalysis: null, companyResearch: null, history: [] },
    editable: false,
    drafts: [],
    interviewAnalyses: [],
  };
}

export async function generateMetadata({ params }: PageProps<"/jobs/[id]">): Promise<Metadata> {
  const { id } = await params;
  const detail = await loadDetail(id);
  return { title: detail ? detail.app.company.name : "企業が見つかりません" };
}

function InfoRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 py-3 sm:grid-cols-[10rem_1fr] sm:gap-4">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-sm break-words">{children ?? <span className="text-muted-foreground">未登録</span>}</dd>
    </div>
  );
}

function Empty({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="space-y-4 rounded-lg border border-dashed bg-muted/40 p-6 text-center text-sm text-muted-foreground">
      <p>{children}</p>
      {action ? <div className="flex justify-center">{action}</div> : null}
    </div>
  );
}

function SkillBadges({ skills, variant }: { skills: string[]; variant: "secondary" | "outline" }) {
  if (skills.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {skills.map((s) => (
        <Badge key={s} variant={variant}>
          {s}
        </Badge>
      ))}
    </div>
  );
}

export default async function JobDetailPage({ params }: PageProps<"/jobs/[id]">) {
  const { id } = await params;
  const detail = await loadDetail(id);
  if (!detail) notFound();
  const { app, editable, drafts, interviewAnalyses } = detail;
  const stageLabels = Object.fromEntries(app.interviews.map((i) => [i.id, interviewStageLabel(i.stage)]));
  const posting = app.posting;

  // 選考の進み具合（終了ステータスは除く）
  const flow = APPLICATION_STATUSES.filter((s) => s.stage !== "closed");
  const currentIndex = flow.findIndex((s) => s.value === app.status);
  const closedLabel = currentIndex === -1 ? APPLICATION_STATUSES.find((s) => s.value === app.status)?.label : null;
  const demo = editable ? undefined : true;

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link href="/jobs">
          <ArrowLeft /> 求人・企業一覧
        </Link>
      </Button>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-4">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-accent text-primary">
            <Building2 className="size-6" aria-hidden />
          </span>
          <div className="min-w-0 space-y-1">
            <p className="text-xs text-muted-foreground">{app.company.industry ?? "業界未登録"}</p>
            <h1 className="text-xl font-bold break-words text-navy sm:text-2xl">{app.company.name}</h1>
            <p className="text-sm">{posting?.title ?? "求人未登録"}</p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <StatusBadge status={app.status} />
              <MatchScore score={app.matchScore} />
              {app.priority ? <Badge variant="outline">優先度 {app.priority}</Badge> : null}
            </div>
          </div>
        </div>
        {editable ? (
          <div className="flex shrink-0 items-center gap-2">
            <EditPostingDialog
              applicationId={app.id}
              defaults={{
                companyName: app.company.name,
                industry: app.company.industry,
                websiteUrl: app.company.website,
                ...posting,
              }}
            />
            <DeleteApplicationButton applicationId={app.id} name={app.company.name} />
          </div>
        ) : (
          <SampleDataNotice />
        )}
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

      <Card>
        <CardHeader>
          <CardTitle>選考状況</CardTitle>
          {closedLabel ? <CardDescription>この応募は「{closedLabel}」で終了しています</CardDescription> : null}
        </CardHeader>
        <CardContent className="space-y-5">
          <ol className="scrollbar-none flex gap-1 overflow-x-auto pb-1">
            {flow.map((s, i) => (
              <li key={s.value} className="min-w-20 flex-1">
                <div className={cn("h-1.5 rounded-full", i <= currentIndex ? "bg-primary" : "bg-muted")} />
                <p className={cn("mt-2 text-[11px] whitespace-nowrap", i === currentIndex ? "font-semibold text-primary" : "text-muted-foreground")}>
                  {s.label}
                </p>
              </li>
            ))}
          </ol>
          {editable ? (
            <StatusForm
              applicationId={app.id}
              status={app.status}
              priority={app.priority}
              responseDeadline={isoToLocalDateTime(app.responseDeadline)}
            />
          ) : null}
          {app.appliedAt ? <p className="text-xs text-muted-foreground">応募日：{formatDate(app.appliedAt)}</p> : null}
        </CardContent>
      </Card>

      <Tabs defaultValue="posting">
        <div className="scrollbar-none -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <TabsList>
            <TabsTrigger value="posting">求人情報</TabsTrigger>
            <TabsTrigger value="company">企業研究</TabsTrigger>
            <TabsTrigger value="analysis">AI分析</TabsTrigger>
            <TabsTrigger value="documents">書類</TabsTrigger>
            <TabsTrigger value="interviews">面接・履歴</TabsTrigger>
            <TabsTrigger value="memo">メモ</TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="posting">
          <Card>
            <CardContent>
              {posting ? (
                <dl className="divide-y">
                  <InfoRow label="求人タイトル">{posting.title}</InfoRow>
                  <InfoRow label="勤務地">{posting.location}</InfoRow>
                  <InfoRow label="年収">{formatSalaryRange(posting.salaryMin, posting.salaryMax)}</InfoRow>
                  <InfoRow label="雇用形態">{posting.employmentType}</InfoRow>
                  <InfoRow label="リモートワーク">{posting.remotePolicy}</InfoRow>
                  <InfoRow label="必須スキル">
                    {posting.requiredSkills.length ? <SkillBadges skills={posting.requiredSkills} variant="secondary" /> : null}
                  </InfoRow>
                  <InfoRow label="歓迎スキル">
                    {posting.preferredSkills.length ? <SkillBadges skills={posting.preferredSkills} variant="outline" /> : null}
                  </InfoRow>
                  {posting.description ? (
                    <InfoRow label="仕事内容">
                      <p className="leading-relaxed whitespace-pre-wrap">{posting.description}</p>
                    </InfoRow>
                  ) : null}
                  <InfoRow label="求人URL">
                    {posting.url && isHttpUrl(posting.url) ? (
                      <a href={posting.url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 break-all text-primary hover:underline">
                        {posting.url} <ExternalLink className="size-3 shrink-0" aria-hidden />
                      </a>
                    ) : null}
                  </InfoRow>
                  <InfoRow label="出典">{posting.source}</InfoRow>
                  <InfoRow label="情報取得日時">{posting.fetchedAt ? formatDateTime(posting.fetchedAt) : null}</InfoRow>
                </dl>
              ) : (
                <Empty>求人情報はまだ登録されていません。「編集」から登録できます。</Empty>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="company">
          <Card>
            <CardHeader className="flex flex-row items-start justify-between gap-3">
              <div className="space-y-1.5">
                <CardTitle>企業研究</CardTitle>
                {app.company.website && isHttpUrl(app.company.website) ? (
                  <a href={app.company.website} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 text-sm break-all text-primary hover:underline">
                    企業サイト <ExternalLink className="size-3" aria-hidden />
                  </a>
                ) : null}
              </div>
              {app.companyResearch ? <CompanyResearchDialog applicationId={app.id} label="調べ直す" disabled={demo} /> : null}
            </CardHeader>
            <CardContent>
              {app.companyResearch ? (
                <CompanyResearchView result={app.companyResearch.stored.result} createdAt={app.companyResearch.createdAt} />
              ) : (
                <div className="space-y-4">
                  {app.company.overview ? <p className="text-sm leading-relaxed">{app.company.overview}</p> : null}
                  <Empty action={<CompanyResearchDialog applicationId={app.id} label="AIで企業研究" disabled={demo} />}>
                    企業概要・事業内容・主なサービス・企業文化・求人内容との整合性を、公開情報をもとにAIがまとめます。
                  </Empty>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="analysis">
          <Card>
            <CardHeader className="flex flex-row items-start justify-between gap-3">
              <CardTitle>求人分析</CardTitle>
              {app.jobAnalysis ? <JobAnalysisDialog applicationId={app.id} label="分析し直す" disabled={demo || !posting} /> : null}
            </CardHeader>
            <CardContent>
              {app.jobAnalysis ? (
                <JobAnalysisView result={app.jobAnalysis.stored.result} createdAt={app.jobAnalysis.createdAt} />
              ) : (
                <Empty
                  action={
                    <JobAnalysisDialog applicationId={app.id} label="AIで求人を分析" disabled={demo || !posting} />
                  }
                >
                  経歴との適合度、必須スキルとの比較、年収・待遇、メリット・デメリット、応募優先度をAIが分析します。
                </Empty>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="documents">
          <Card>
            <CardHeader className="flex flex-row items-start justify-between gap-3">
              <div className="space-y-1.5">
                <CardTitle>この応募先の書類</CardTitle>
                <CardDescription>志望動機や、この企業向けの自己PR・職務経歴書を作成します</CardDescription>
              </div>
              <NewDraftButton enabled={editable} query={`?type=motivation&application=${app.id}`} />
            </CardHeader>
            <CardContent>
              <DraftList drafts={drafts} showCompany={false} empty={editable ? "まだ書類はありません" : "デモモードでは書類を作成できません"} />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="interviews">
          <div className="space-y-6">
            <Card>
              <CardHeader className="flex flex-row items-start justify-between gap-3">
                <div className="space-y-1.5">
                  <CardTitle>面接</CardTitle>
                  <CardDescription>「対策・記録」から想定質問・模擬面接・面接後の振り返りができます</CardDescription>
                </div>
                {editable ? <AddInterviewDialog applicationId={app.id} /> : null}
              </CardHeader>
              <CardContent>
                <InterviewList interviews={app.interviews} editable={editable} applicationId={app.id} />
              </CardContent>
            </Card>
            {editable ? (
              <Card>
                <CardHeader>
                  <CardTitle>面接対策の履歴</CardTitle>
                </CardHeader>
                <CardContent>
                  <InterviewAnalysisHistory items={interviewAnalyses} stageLabels={stageLabels} />
                </CardContent>
              </Card>
            ) : null}
            <Card>
              <CardHeader>
                <CardTitle>応募履歴</CardTitle>
              </CardHeader>
              <CardContent>
                {app.history.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{editable ? "履歴はまだありません" : "デモモードでは履歴を記録しません"}</p>
                ) : (
                  <ol className="space-y-3 border-l pl-4" data-testid="application-history">
                    {app.history.map((h) => (
                      <li key={h.id} className="relative">
                        <span className="absolute top-1.5 -left-[1.3rem] size-2 rounded-full bg-primary" aria-hidden />
                        <p className="text-sm">{h.summary}</p>
                        <p className="text-xs text-muted-foreground">{formatDateTime(h.createdAt)}</p>
                      </li>
                    ))}
                  </ol>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="memo">
          <Card>
            <CardContent>
              {editable ? (
                <MemoForm applicationId={app.id} memo={app.memo} />
              ) : app.memo ? (
                <p className="text-sm leading-relaxed whitespace-pre-wrap">{app.memo}</p>
              ) : (
                <p className="text-sm text-muted-foreground">メモはまだありません</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {editable ? null : (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Sparkles className="size-3" aria-hidden /> デモモードでは編集・AI分析はできません
        </p>
      )}
    </div>
  );
}
