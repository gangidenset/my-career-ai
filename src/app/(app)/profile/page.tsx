import type { Metadata } from "next";
import { FileText, GraduationCap, Pencil, Upload, BriefcaseBusiness } from "lucide-react";
import { ComingSoonButton } from "@/components/common/coming-soon";
import { PageHeader } from "@/components/common/page-header";
import { SampleDataNotice } from "@/components/common/sample-data-notice";
import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  formatDateTime,
  formatFileSize,
  formatSalaryRange,
  formatYearMonth,
} from "@/lib/format";
import {
  SAMPLE_CAREER_HISTORIES,
  SAMPLE_DOCUMENTS,
  SAMPLE_PROFILE,
  SAMPLE_SKILLS,
} from "@/lib/sample-data";
import { cn } from "@/lib/utils";
import type { DocumentFile } from "@/types/domain";

export const metadata: Metadata = { title: "プロフィール・書類管理" };

const DOCUMENT_KIND_LABEL: Record<DocumentFile["kind"], string> = {
  resume: "履歴書",
  cv: "職務経歴書",
  other: "その他",
};

function InfoRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 py-3 sm:grid-cols-[10rem_1fr] sm:gap-4">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-sm">{children}</dd>
    </div>
  );
}

function TagList({ items }: { items: string[] }) {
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
        <span
          key={n}
          className={cn("h-1.5 w-4 rounded-full", n <= level ? "bg-primary" : "bg-muted")}
        />
      ))}
    </span>
  );
}

const editButton = (
  <ComingSoonButton phase={2}>
    <Pencil /> 編集
  </ComingSoonButton>
);

export default function ProfilePage() {
  const p = SAMPLE_PROFILE;
  const works = SAMPLE_CAREER_HISTORIES.filter((c) => c.kind === "work");
  const educations = SAMPLE_CAREER_HISTORIES.filter((c) => c.kind === "education");
  const skills = SAMPLE_SKILLS.filter((s) => s.category === "skill");
  const certifications = SAMPLE_SKILLS.filter((s) => s.category === "certification");

  return (
    <div className="space-y-6">
      <PageHeader
        title="プロフィール・書類管理"
        description="AIが参照するあなたの基本情報と、転職活動に必要な書類を管理します"
        actions={<SampleDataNotice />}
      />

      <Tabs defaultValue="basic">
        <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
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
              <CardAction>{editButton}</CardAction>
            </CardHeader>
            <CardContent>
              <dl className="divide-y">
                <InfoRow label="氏名">{p.fullName}</InfoRow>
                <InfoRow label="年齢">{p.age !== null ? `${p.age}歳` : "未設定"}</InfoRow>
                <InfoRow label="居住地">{p.location}</InfoRow>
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
              <CardAction>{editButton}</CardAction>
            </CardHeader>
            <CardContent>
              <ol className="space-y-5">
                {works.map((w) => (
                  <li key={w.id} className="border-l-2 border-primary/30 pl-4">
                    <p className="text-xs text-muted-foreground">
                      {formatYearMonth(w.startDate)} 〜 {formatYearMonth(w.endDate)}
                    </p>
                    <p className="mt-0.5 font-medium">{w.organization}</p>
                    <p className="text-sm text-muted-foreground">{w.title}</p>
                    {w.description ? (
                      <p className="mt-2 text-sm leading-relaxed">{w.description}</p>
                    ) : null}
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <GraduationCap className="size-4 text-primary" aria-hidden />
                学歴
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-3">
                {educations.map((e) => (
                  <li key={e.id}>
                    <p className="text-xs text-muted-foreground">
                      {formatYearMonth(e.startDate)} 〜 {formatYearMonth(e.endDate)}
                    </p>
                    <p className="mt-0.5 text-sm font-medium">
                      {e.organization} {e.title}
                    </p>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="skills" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>技術スキル</CardTitle>
              <CardAction>{editButton}</CardAction>
            </CardHeader>
            <CardContent>
              <ul className="divide-y">
                {skills.map((s) => (
                  <li key={s.id} className="flex items-center gap-4 py-3">
                    <span className="flex-1 text-sm font-medium">{s.name}</span>
                    {s.years !== null ? (
                      <span className="text-xs text-muted-foreground">{s.years}年</span>
                    ) : null}
                    {s.level !== null ? <SkillLevel level={s.level} /> : null}
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>保有資格</CardTitle>
            </CardHeader>
            <CardContent>
              <TagList items={certifications.map((c) => c.name)} />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="preferences">
          <Card>
            <CardHeader>
              <CardTitle>希望条件</CardTitle>
              <CardAction>{editButton}</CardAction>
            </CardHeader>
            <CardContent>
              <dl className="divide-y">
                <InfoRow label="希望職種">
                  <TagList items={p.desiredJobTypes} />
                </InfoRow>
                <InfoRow label="希望勤務地">
                  <TagList items={p.desiredLocations} />
                </InfoRow>
                <InfoRow label="希望年収">
                  {formatSalaryRange(p.desiredSalaryMin, p.desiredSalaryMax)}
                </InfoRow>
                <InfoRow label="転職理由">
                  <p className="leading-relaxed">{p.jobChangeReason}</p>
                </InfoRow>
                <InfoRow label="重視する条件">
                  <ol className="flex flex-wrap gap-1.5">
                    {p.priorities.map((item, i) => (
                      <li key={item}>
                        <Badge variant="outline">
                          {i + 1}. {item}
                        </Badge>
                      </li>
                    ))}
                  </ol>
                </InfoRow>
              </dl>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="documents" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>書類のアップロード</CardTitle>
              <CardDescription>
                アップロードした書類はAIが解析し、内容を確認・修正したうえでプロフィールに反映できます。
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div
                aria-disabled
                className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed bg-muted/30 px-6 py-10 text-center"
              >
                <span className="flex size-11 items-center justify-center rounded-full bg-accent text-primary">
                  <Upload className="size-5" aria-hidden />
                </span>
                <p className="mt-3 text-sm font-medium">ファイルをドラッグ＆ドロップ</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  PDF・Word（.docx）に対応予定 ・ 非公開ストレージに保存
                </p>
                <div className="mt-4">
                  <ComingSoonButton phase={2}>ファイルを選択</ComingSoonButton>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>保存済みの書類</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="divide-y">
                {SAMPLE_DOCUMENTS.map((doc) => (
                  <li key={doc.id} className="flex items-center gap-3 py-3">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent text-primary">
                      <FileText className="size-4" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{doc.title}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {doc.fileName} ・ {formatFileSize(doc.sizeBytes)} ・{" "}
                        {formatDateTime(doc.uploadedAt)}
                      </p>
                    </div>
                    <Badge variant="secondary" className="hidden sm:inline-flex">
                      {DOCUMENT_KIND_LABEL[doc.kind]}
                    </Badge>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
