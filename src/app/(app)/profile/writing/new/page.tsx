import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";
import { NewDraft } from "@/components/writing/new-draft";
import { getAuthContext } from "@/lib/auth";
import { listApplications } from "@/lib/data/jobs";
import { getProfileBundle } from "@/lib/data/profile";
import { DOC_TYPES } from "@/lib/validation/writing";
import type { DocType } from "@/types/database";

export const metadata: Metadata = { title: "書類を作成" };

export default async function NewDraftPage({ searchParams }: PageProps<"/profile/writing/new">) {
  const ctx = await getAuthContext();
  const { type, application } = await searchParams;
  const back = (
    <Button asChild variant="ghost" size="sm" className="-ml-2">
      <Link href="/profile?tab=documents">
        <ArrowLeft /> プロフィール・書類
      </Link>
    </Button>
  );
  if (ctx.mode !== "authenticated") {
    return (
      <div className="space-y-6">
        {back}
        <PageHeader title="書類を作成" />
        <p role="note" className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
          デモモードでは書類を作成できません（Supabaseを設定してください）
        </p>
      </div>
    );
  }
  const [apps, bundle] = await Promise.all([listApplications(ctx.supabase), getProfileBundle(ctx.supabase)]);
  const applications = apps.map((a) => ({ id: a.id, label: `${a.company.name}${a.posting ? `（${a.posting.title}）` : ""}` }));
  const documents = bundle.documents
    .filter((d) => d.extractionStatus === "done")
    .map((d) => ({ id: d.id, label: `${d.title}（${d.fileName}）` }));
  const defaultType = (DOC_TYPES.find((d) => d.value === type)?.value ?? "self_pr") as DocType;
  const defaultApplicationId = typeof application === "string" && applications.some((a) => a.id === application) ? application : null;

  return (
    <div className="space-y-6">
      {back}
      <PageHeader title="書類を作成" description="登録したプロフィール・職歴・応募先の情報をもとに、任意のAIで下書きを作ります。提出・最終確定はご自身で行います。" />
      <NewDraft applications={applications} documents={documents} defaultType={defaultType} defaultApplicationId={defaultApplicationId} />
    </div>
  );
}
