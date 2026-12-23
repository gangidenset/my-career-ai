import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/common/page-header";
import { NewApplication } from "@/components/jobs/new-application";
import { Button } from "@/components/ui/button";
import { getAuthContext } from "@/lib/auth";

export const metadata: Metadata = { title: "求人を登録" };

export default async function NewJobPage() {
  const ctx = await getAuthContext();
  const editable = ctx.mode === "authenticated";
  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link href="/jobs">
          <ArrowLeft /> 求人・企業一覧
        </Link>
      </Button>
      <PageHeader
        title="求人を登録"
        description="求人URLから読み込むか、手動で入力します。応募・企業への連絡はアプリからは行いません。"
      />
      {editable ? null : (
        <p role="note" className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
          デモモードでは登録できません（Supabaseを設定してください）
        </p>
      )}
      <NewApplication enabled={editable} />
    </div>
  );
}
