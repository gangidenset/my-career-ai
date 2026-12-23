import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, MessageSquareText } from "lucide-react";
import { AnalysisFeedback } from "@/components/agent/analysis-feedback";
import { CareerAnalysisView } from "@/components/agent/career-analysis-view";
import { DeleteAnalysisButton } from "@/components/agent/delete-analysis-button";
import { PageHeader } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getAuthContext } from "@/lib/auth";
import { getCareerAnalysis } from "@/lib/data/agent";
import { formatDateTime } from "@/lib/format";
import { idSchema } from "@/lib/validation/profile";

export const metadata: Metadata = { title: "キャリア分析" };

export default async function AnalysisPage({ params }: PageProps<"/agent/analyses/[id]">) {
  const ctx = await getAuthContext();
  if (ctx.mode === "demo") notFound();

  const { id } = await params;
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) notFound();
  const record = await getCareerAnalysis(ctx.supabase, parsedId.data);
  if (!record) notFound();

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link href="/agent">
          <ArrowLeft /> AI転職エージェント
        </Link>
      </Button>
      <PageHeader
        title={record.title ?? "キャリア分析"}
        description={`${formatDateTime(record.createdAt)} に作成。登録情報にもとづくAIの分析です。内容に誤りがあれば下の欄で修正してください。`}
        actions={<DeleteAnalysisButton id={record.id} />}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <CareerAnalysisView result={record.analysis.result} />
        <aside className="min-w-0 space-y-4">
          <Card className="gap-4 lg:sticky lg:top-6">
            <CardHeader>
              <CardTitle className="text-base">評価・修正</CardTitle>
              <CardDescription>AIの分析をあなたが評価・修正できます</CardDescription>
            </CardHeader>
            <CardContent>
              <AnalysisFeedback analysisId={record.id} rating={record.userRating} feedback={record.userFeedback} />
            </CardContent>
          </Card>
          <Button asChild variant="outline" className="w-full">
            <Link href="/agent">
              <MessageSquareText /> この分析についてAIに相談する
            </Link>
          </Button>
        </aside>
      </div>
    </div>
  );
}
