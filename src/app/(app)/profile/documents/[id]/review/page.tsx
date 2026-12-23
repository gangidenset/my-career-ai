import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { PageHeader } from "@/components/common/page-header";
import { ExtractionReview } from "@/components/profile/extraction-review";
import { Button } from "@/components/ui/button";
import { readStoredExtraction } from "@/lib/ai/resume-extraction";
import { getAuthContext } from "@/lib/auth";
import { getDocumentRow, getProfileBundle } from "@/lib/data/profile";
import { formatDateTime } from "@/lib/format";
import { idSchema } from "@/lib/validation/profile";

export const metadata: Metadata = { title: "解析結果の確認" };

export default async function ReviewPage({ params }: PageProps<"/profile/documents/[id]/review">) {
  const ctx = await getAuthContext();
  if (ctx.mode === "demo") notFound();

  const { id } = await params;
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) notFound();

  const doc = await getDocumentRow(ctx.supabase, parsedId.data);
  const extraction = doc ? readStoredExtraction(doc.extracted_data) : null;
  if (!doc || !extraction) notFound();

  const current = await getProfileBundle(ctx.supabase);

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link href="/profile">
          <ArrowLeft /> プロフィール・書類
        </Link>
      </Button>
      <PageHeader
        title="解析結果の確認"
        description={`「${doc.title}」をAIが解析した結果です（${formatDateTime(extraction.parsedAt)}）。反映する項目を選び、必要に応じて修正してください。`}
      />
      <p className="flex items-start gap-2 rounded-lg border bg-background px-4 py-3 text-xs text-muted-foreground">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
        AIの抽出結果には誤りが含まれる可能性があります。プロフィールには、あなたが確認して選んだ項目だけが反映されます。
        {extraction.redactedCount > 0
          ? ` 送信前に連絡先情報など${extraction.redactedCount}件を伏せ字にしました。`
          : null}
      </p>
      <ExtractionReview
        documentId={doc.id}
        extraction={extraction.result}
        current={current}
        alreadyApplied={doc.applied_at !== null}
      />
    </div>
  );
}
