import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Building2 } from "lucide-react";
import { PageHeader } from "@/components/common/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DraftDetailView } from "@/components/writing/draft-detail";
import { getAuthContext } from "@/lib/auth";
import { getDraft } from "@/lib/data/writing";
import { idSchema } from "@/lib/validation/profile";
import { docTypeLabel } from "@/lib/validation/writing";

async function load(id: string) {
  const ctx = await getAuthContext();
  // デモモードでは書類を作成しないため、詳細画面もない
  if (ctx.mode !== "authenticated" || !idSchema.safeParse(id).success) return null;
  return getDraft(ctx.supabase, id);
}

export async function generateMetadata({ params }: PageProps<"/profile/writing/[id]">): Promise<Metadata> {
  const draft = await load((await params).id);
  return { title: draft ? (draft.title ?? docTypeLabel(draft.docType)) : "書類が見つかりません" };
}

export default async function DraftPage({ params }: PageProps<"/profile/writing/[id]">) {
  const draft = await load((await params).id);
  if (!draft) notFound();
  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link href={draft.applicationId ? `/jobs/${draft.applicationId}` : "/profile?tab=documents"}>
          <ArrowLeft /> {draft.applicationId ? "応募先に戻る" : "プロフィール・書類"}
        </Link>
      </Button>
      <PageHeader
        title={draft.title ?? docTypeLabel(draft.docType)}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">{docTypeLabel(draft.docType)}</Badge>
            {draft.companyName && draft.applicationId ? (
              <Link href={`/jobs/${draft.applicationId}`} className="inline-flex items-center gap-1 text-primary hover:underline">
                <Building2 className="size-3" aria-hidden /> {draft.companyName}
              </Link>
            ) : null}
            {draft.finalVersion ? <Badge>第{draft.finalVersion}版で確定</Badge> : <Badge variant="outline">下書き</Badge>}
          </span>
        }
      />
      <DraftDetailView draft={draft} editable />
    </div>
  );
}
