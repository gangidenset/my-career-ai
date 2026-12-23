import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/common/page-header";
import { JobSearch, type SearchDefaults } from "@/components/jobs/job-search";
import { Button } from "@/components/ui/button";
import { getAuthContext } from "@/lib/auth";
import { getProfileBundle } from "@/lib/data/profile";

export const metadata: Metadata = { title: "AI求人検索" };

export default async function JobSearchPage() {
  const ctx = await getAuthContext();
  const editable = ctx.mode === "authenticated";
  let defaults: SearchDefaults = { jobTypes: [], locations: [], salaryMin: null, skills: [] };
  if (editable) {
    const { profile, skills } = await getProfileBundle(ctx.supabase);
    defaults = {
      jobTypes: profile.desiredJobTypes,
      locations: profile.desiredLocations,
      salaryMin: profile.desiredSalaryMin,
      skills: skills.filter((s) => s.category === "skill").map((s) => s.name),
    };
  }
  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link href="/jobs">
          <ArrowLeft /> 求人・企業一覧
        </Link>
      </Button>
      <PageHeader
        title="AI求人検索"
        description="希望条件と経歴から、Web検索ができるAIに求人を探してもらうプロンプトを作ります。選んだ求人だけを登録します。"
      />
      {editable ? null : (
        <p role="note" className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
          デモモードでは検索できません（Supabaseを設定してください）
        </p>
      )}
      <JobSearch enabled={editable} defaults={defaults} />
    </div>
  );
}
