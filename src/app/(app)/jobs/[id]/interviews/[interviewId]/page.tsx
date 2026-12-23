import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarClock } from "lucide-react";
import { InterviewAnalysisHistory } from "@/components/interviews/analysis-history";
import { InterviewRecordForm } from "@/components/interviews/interview-record";
import { MockInterview } from "@/components/interviews/mock-interview";
import { PrepQuestionList, QuestionsDialog } from "@/components/interviews/prep-questions";
import { PageHeader } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getAuthContext } from "@/lib/auth";
import { getInterview, listInterviewAnalyses } from "@/lib/data/interviews";
import { interviewStageLabel } from "@/lib/data/jobs";
import { formatDateTime } from "@/lib/format";
import { idSchema } from "@/lib/validation/profile";
import { INTERVIEW_FORMATS } from "@/lib/validation/jobs";

async function load(applicationId: string, interviewId: string) {
  const ctx = await getAuthContext();
  // デモモードには面接の記録がないため、この画面もない
  if (ctx.mode !== "authenticated") return null;
  if (!idSchema.safeParse(applicationId).success || !idSchema.safeParse(interviewId).success) return null;
  const interview = await getInterview(ctx.supabase, interviewId);
  if (!interview || interview.applicationId !== applicationId) return null;
  const [{ data: app }, analyses] = await Promise.all([
    ctx.supabase.from("applications").select("company_id").eq("id", applicationId).single(),
    listInterviewAnalyses(ctx.supabase, applicationId),
  ]);
  const { data: company } = app
    ? await ctx.supabase.from("companies").select("name").eq("id", app.company_id).single()
    : { data: null };
  return { interview, companyName: company?.name ?? "応募先", analyses: analyses.filter((a) => a.stored.interviewId === interviewId) };
}

export async function generateMetadata({ params }: PageProps<"/jobs/[id]/interviews/[interviewId]">): Promise<Metadata> {
  const { id, interviewId } = await params;
  const data = await load(id, interviewId);
  return { title: data ? `${data.companyName} ${interviewStageLabel(data.interview.stage)}` : "面接が見つかりません" };
}

export default async function InterviewPage({ params }: PageProps<"/jobs/[id]/interviews/[interviewId]">) {
  const { id, interviewId } = await params;
  const data = await load(id, interviewId);
  if (!data) notFound();
  const { interview, companyName, analyses } = data;
  const stage = interviewStageLabel(interview.stage);
  const format = INTERVIEW_FORMATS.find((f) => f.value === interview.format)?.label;

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link href={`/jobs/${id}`}>
          <ArrowLeft /> {companyName}
        </Link>
      </Button>
      <PageHeader
        title={`${stage}の対策`}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <span>{companyName}</span>
            <span className="inline-flex items-center gap-1">
              <CalendarClock className="size-3.5" aria-hidden />
              {interview.scheduledAt ? formatDateTime(interview.scheduledAt) : "日時未定"}
              {format ? ` ・ ${format}` : ""}
            </span>
          </span>
        }
      />

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
          <div className="space-y-1.5">
            <CardTitle>想定質問と回答例</CardTitle>
            <CardDescription>回答例は登録情報をもとにした下書きです。自分の言葉で回答を書いて練習しましょう。</CardDescription>
          </div>
          <QuestionsDialog interviewId={interview.id} hasQuestions={interview.prep.length > 0} />
        </CardHeader>
        <CardContent>
          <PrepQuestionList interviewId={interview.id} questions={interview.prep} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>模擬面接</CardTitle>
        </CardHeader>
        <CardContent>
          <MockInterview interviewId={interview.id} questions={interview.prep} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>面接後の記録・振り返り</CardTitle>
          <CardDescription>面接が終わったら、聞かれた質問・回答・手応えを記録します。次の面接の対策に使われます。</CardDescription>
        </CardHeader>
        <CardContent>
          <InterviewRecordForm interviewId={interview.id} asked={interview.asked} reflection={interview.reflection} result={interview.result} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>面接対策の履歴</CardTitle>
        </CardHeader>
        <CardContent>
          <InterviewAnalysisHistory items={analyses} />
        </CardContent>
      </Card>
    </div>
  );
}
