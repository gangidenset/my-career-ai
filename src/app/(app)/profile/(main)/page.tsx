import type { Metadata } from "next";
import { BriefcaseBusiness, GraduationCap, Info } from "lucide-react";
import { PageHeader } from "@/components/common/page-header";
import { SampleDataNotice } from "@/components/common/sample-data-notice";
import { DocumentList } from "@/components/profile/document-list";
import { DraftList, NewDraftButton } from "@/components/writing/draft-list";
import { listDrafts } from "@/lib/data/writing";
import { DocumentUploader } from "@/components/profile/document-uploader";
import {
  BasicInfoDialog,
  CareerDialog,
  DeleteCareerButton,
  DeleteSkillButton,
  PreferencesDialog,
  SkillDialog,
} from "@/components/profile/profile-forms";
import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { isAiConfigured } from "@/lib/ai/config";
import { getAuthContext } from "@/lib/auth";
import { getProfileBundle } from "@/lib/data/profile";
import { formatSalaryRange, formatYearMonth } from "@/lib/format";
import { SAMPLE_PROFILE_BUNDLE } from "@/lib/sample-data";
import { cn } from "@/lib/utils";
import type { CareerHistory, ProfileBundle } from "@/types/domain";

export const metadata: Metadata = { title: "プロフィール・書類管理" };

// 書類アップロード時のテキスト抽出・AI解析に時間がかかる場合がある
export const maxDuration = 60;

function InfoRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 py-3 sm:grid-cols-[10rem_1fr] sm:gap-4">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-sm">{children}</dd>
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <span className="text-muted-foreground">{children}</span>;
}

function TagList({ items }: { items: string[] }) {
  if (items.length === 0) return <Empty>未設定</Empty>;
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((item) => (
        <Badge key={item} variant="secondary">
          {item}
        </Badge>
      ))}
    </div>
  );
}

function SkillLevel({ level }: { level: number }) {
  return (
    <span className="flex gap-0.5" aria-label={`習熟度 ${level} / 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} className={cn("h-1.5 w-4 rounded-full", n <= level ? "bg-primary" : "bg-muted")} />
      ))}
    </span>
  );
}

function period(c: CareerHistory): string {
  const start = c.startDate ? formatYearMonth(c.startDate) : "時期未設定";
  const end = c.isCurrent ? "現在" : c.endDate ? formatYearMonth(c.endDate) : "";
  return end ? `${start} 〜 ${end}` : start;
}

function CareerList({ items, editable }: { items: CareerHistory[]; editable: boolean }) {
  if (items.length === 0) return <p className="text-sm text-muted-foreground">まだ登録されていません</p>;
  return (
    <ol className="space-y-5">
      {items.map((c) => (
        <li key={c.id} className="flex gap-2 border-l-2 border-primary/30 pl-4">
          <div className="min-w-0 flex-1">
            <p className="text-xs text-muted-foreground">{period(c)}</p>
            <p className="mt-0.5 font-medium">{c.organization}</p>
            {c.title ? <p className="text-sm text-muted-foreground">{c.title}</p> : null}
            {c.description ? <p className="mt-2 text-sm leading-relaxed whitespace-pre-wrap">{c.description}</p> : null}
          </div>
          {editable ? (
            <div className="flex shrink-0 items-start">
              <CareerDialog career={c} kind={c.kind} />
              <DeleteCareerButton career={c} />
            </div>
          ) : null}
        </li>
      ))}
    </ol>
  );
}

export default async function ProfilePage({ searchParams }: PageProps<"/profile">) {
  const { tab } = await searchParams;
  const ctx = await getAuthContext();
  const editable = ctx.mode === "authenticated";
  const [data, drafts] = editable
    ? await Promise.all([getProfileBundle(ctx.supabase), listDrafts(ctx.supabase)])
    : [SAMPLE_PROFILE_BUNDLE as ProfileBundle, []];
  const aiEnabled = isAiConfigured();

  const p = data.profile;
  const works = data.careers.filter((c) => c.kind === "work");
  const educations = data.careers.filter((c) => c.kind === "education");
  const skills = data.skills.filter((s) => s.category === "skill");
  const certifications = data.skills.filter((s) => s.category === "certification");

  return (
    <div className="space-y-6">
      <PageHeader
        title="プロフィール・書類管理"
        description="AIが参照するあなたの基本情報と、転職活動に必要な書類を管理します"
        actions={editable ? null : <SampleDataNotice />}
      />

      {!editable ? (
        <p className="flex items-center gap-2 rounded-lg border bg-background px-4 py-3 text-sm text-muted-foreground">
          <Info className="size-4 shrink-0 text-primary" aria-hidden />
          デモモードのため編集・アップロードはできません。Supabaseを設定してログインすると利用できます。
        </p>
      ) : null}

      <Tabs defaultValue={tab === "documents" ? "documents" : "basic"}>
        <div className="scrollbar-none -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <TabsList>
            <TabsTrigger value="basic">基本情報</TabsTrigger>
            <TabsTrigger value="career">職歴・学歴</TabsTrigger>
            <TabsTrigger value="skills">スキル・資格</TabsTrigger>
            <TabsTrigger value="preferences">希望条件</TabsTrigger>
            <TabsTrigger value="documents">書類</TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="basic">
          <Card>
            <CardHeader>
              <CardTitle>基本情報</CardTitle>
              {editable ? (
                <CardAction>
                  <BasicInfoDialog profile={p} />
                </CardAction>
              ) : null}
            </CardHeader>
            <CardContent>
              <dl className="divide-y">
                <InfoRow label="氏名">{p.fullName ?? <Empty>未設定</Empty>}</InfoRow>
                <InfoRow label="年齢">{p.age !== null ? `${p.age}歳` : <Empty>未設定</Empty>}</InfoRow>
                <InfoRow label="居住地">{p.location ?? <Empty>未設定</Empty>}</InfoRow>
              </dl>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="career" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BriefcaseBusiness className="size-4 text-primary" aria-hidden />
                職歴・実務経験
              </CardTitle>
              {editable ? (
                <CardAction>
                  <CareerDialog kind="work" />
                </CardAction>
              ) : null}
            </CardHeader>
            <CardContent>
              <CareerList items={works} editable={editable} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <GraduationCap className="size-4 text-primary" aria-hidden />
                学歴
              </CardTitle>
              {editable ? (
                <CardAction>
                  <CareerDialog kind="education" />
                </CardAction>
              ) : null}
            </CardHeader>
            <CardContent>
              <CareerList items={educations} editable={editable} />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="skills" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>技術スキル</CardTitle>
              {editable ? (
                <CardAction>
                  <SkillDialog category="skill" />
                </CardAction>
              ) : null}
            </CardHeader>
            <CardContent>
              {skills.length === 0 ? (
                <p className="text-sm text-muted-foreground">まだ登録されていません</p>
              ) : (
                <ul className="divide-y">
                  {skills.map((s) => (
                    <li key={s.id} className="flex items-center gap-3 py-2.5">
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">{s.name}</span>
                      {s.years !== null ? <span className="text-xs text-muted-foreground">{s.years}年</span> : null}
                      {s.level !== null ? <SkillLevel level={s.level} /> : null}
                      {editable ? (
                        <span className="flex shrink-0">
                          <SkillDialog skill={s} category="skill" />
                          <DeleteSkillButton skill={s} />
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>保有資格</CardTitle>
              {editable ? (
                <CardAction>
                  <SkillDialog category="certification" />
                </CardAction>
              ) : null}
            </CardHeader>
            <CardContent>
              {certifications.length === 0 ? (
                <p className="text-sm text-muted-foreground">まだ登録されていません</p>
              ) : (
                <ul className="divide-y">
                  {certifications.map((s) => (
                    <li key={s.id} className="flex items-center gap-3 py-2.5">
                      <span className="min-w-0 flex-1 truncate text-sm">{s.name}</span>
                      {editable ? (
                        <span className="flex shrink-0">
                          <SkillDialog skill={s} category="certification" />
                          <DeleteSkillButton skill={s} />
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="preferences">
          <Card>
            <CardHeader>
              <CardTitle>希望条件</CardTitle>
              {editable ? (
                <CardAction>
                  <PreferencesDialog profile={p} />
                </CardAction>
              ) : null}
            </CardHeader>
            <CardContent>
              <dl className="divide-y">
                <InfoRow label="希望職種">
                  <TagList items={p.desiredJobTypes} />
                </InfoRow>
                <InfoRow label="希望勤務地">
                  <TagList items={p.desiredLocations} />
                </InfoRow>
                <InfoRow label="希望年収">{formatSalaryRange(p.desiredSalaryMin, p.desiredSalaryMax)}</InfoRow>
                <InfoRow label="転職理由">
                  {p.jobChangeReason ? (
                    <p className="leading-relaxed whitespace-pre-wrap">{p.jobChangeReason}</p>
                  ) : (
                    <Empty>未設定</Empty>
                  )}
                </InfoRow>
                <InfoRow label="重視する条件">
                  {p.priorities.length === 0 ? (
                    <Empty>未設定</Empty>
                  ) : (
                    <ol className="flex flex-wrap gap-1.5">
                      {p.priorities.map((item, i) => (
                        <li key={item}>
                          <Badge variant="outline">
                            {i + 1}. {item}
                          </Badge>
                        </li>
                      ))}
                    </ol>
                  )}
                </InfoRow>
              </dl>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="documents" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>作成した書類</CardTitle>
              <CardDescription>自己PR・志望動機・職務経歴書などをAIと作成し、版ごとに保存します。最終版の確定はご自身で行います。</CardDescription>
              <CardAction>
                <NewDraftButton enabled={editable} />
              </CardAction>
            </CardHeader>
            <CardContent>
              <DraftList drafts={drafts} empty={editable ? "まだ作成した書類はありません" : "デモモードでは書類を作成できません"} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>書類のアップロード</CardTitle>
              <CardDescription>
                アップロードした書類はテキストを抽出し、AIで解析できます。解析結果は確認・修正してからプロフィールに反映します。
              </CardDescription>
            </CardHeader>
            <CardContent>
              <DocumentUploader userId={editable ? ctx.user.id : null} enabled={editable} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>保存済みの書類</CardTitle>
              {editable && !aiEnabled ? (
                <CardDescription>「AIで解析」で作成したプロンプトを、お使いのAIに貼り付けて解析します</CardDescription>
              ) : null}
            </CardHeader>
            <CardContent>
              <DocumentList documents={data.documents} editable={editable} aiEnabled={aiEnabled} />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
