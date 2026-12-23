import { ExternalLink } from "lucide-react";
import { MatchScore } from "@/components/jobs/match-score";
import { Badge } from "@/components/ui/badge";
import { formatDateTime } from "@/lib/format";
import type { CompanyResearch, JobAnalysis } from "@/lib/jobs/ai-schemas";
import { isHttpUrl } from "@/lib/validation/jobs";
import { cn } from "@/lib/utils";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold text-navy">{title}</h3>
      {children}
    </section>
  );
}

function BulletList({ items, empty = "なし" }: { items: string[]; empty?: string }) {
  if (items.length === 0) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <ul className="list-disc space-y-1 pl-5 text-sm">
      {items.map((item, i) => (
        <li key={i}>{item}</li>
      ))}
    </ul>
  );
}

const SKILL_TONE: Record<string, string> = {
  満たしている: "bg-emerald-50 text-emerald-700 border-emerald-200",
  一部満たしている: "bg-amber-50 text-amber-700 border-amber-200",
  不足: "bg-red-50 text-red-700 border-red-200",
  判断できない: "bg-muted text-muted-foreground",
};

function SkillTable({ items }: { items: JobAnalysis["requiredSkills"] }) {
  if (items.length === 0) return <p className="text-sm text-muted-foreground">記載なし</p>;
  return (
    <ul className="divide-y rounded-lg border">
      {items.map((s, i) => (
        <li key={i} className="flex flex-col gap-1 px-3 py-2 sm:flex-row sm:items-start sm:gap-3">
          <Badge variant="outline" className={cn("shrink-0", SKILL_TONE[s.status])}>
            {s.status}
          </Badge>
          <div className="min-w-0">
            <p className="text-sm font-medium">{s.skill}</p>
            <p className="text-xs text-muted-foreground">{s.evidence}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** 求人分析の結果（仕様書 3-3「求人分析」） */
export function JobAnalysisView({ result, createdAt }: { result: JobAnalysis; createdAt: string }) {
  return (
    <div className="space-y-6" data-testid="job-analysis">
      <div className="space-y-2 rounded-lg bg-accent/50 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <MatchScore score={result.matchScore} />
          <Badge>応募優先度 {result.priority.level}/5</Badge>
          <span className="text-xs text-muted-foreground">{formatDateTime(createdAt)} 作成</span>
        </div>
        <p className="text-sm leading-relaxed">{result.summary}</p>
        <p className="text-xs text-muted-foreground">優先度の理由：{result.priority.reason}</p>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="必須スキルとの比較">
          <SkillTable items={result.requiredSkills} />
        </Section>
        <Section title="歓迎スキルとの比較">
          <SkillTable items={result.preferredSkills} />
        </Section>
        <Section title="メリット">
          <BulletList items={result.pros} />
        </Section>
        <Section title="デメリット・懸念点">
          <BulletList items={result.cons} />
        </Section>
      </div>
      <Section title="年収・待遇">
        <p className="text-sm">{result.salaryAndBenefits.assessment}</p>
        <p className="text-sm text-muted-foreground">希望条件との比較：{result.salaryAndBenefits.comparedToDesired}</p>
      </Section>
      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="確認すべきこと">
          <BulletList items={result.questionsToAsk} />
        </Section>
        <Section title="次にやること">
          <BulletList items={result.nextActions} />
        </Section>
      </div>
    </div>
  );
}

/** 企業研究の結果（仕様書 3-3「企業研究」） */
export function CompanyResearchView({ result, createdAt }: { result: CompanyResearch; createdAt: string }) {
  return (
    <div className="space-y-6" data-testid="company-research">
      <p className="text-xs text-muted-foreground">{formatDateTime(createdAt)} 作成 ・ 公開情報をもとにAIがまとめた内容です</p>
      <Section title="企業概要">
        <p className="text-sm leading-relaxed whitespace-pre-wrap">{result.overview}</p>
      </Section>
      <Section title="事業内容">
        <p className="text-sm leading-relaxed whitespace-pre-wrap">{result.business}</p>
      </Section>
      <Section title="主なサービス">
        <BulletList items={result.services} />
      </Section>
      <Section title="企業文化・働き方">
        <p className="text-sm leading-relaxed whitespace-pre-wrap">{result.culture}</p>
      </Section>
      <Section title="求人内容との整合性">
        <p className="text-sm leading-relaxed whitespace-pre-wrap">{result.consistencyWithPosting}</p>
      </Section>
      <Section title="公開情報に基づく企業分析">
        <p className="text-sm leading-relaxed whitespace-pre-wrap">{result.analysis}</p>
      </Section>
      <Section title="参照した情報">
        {result.sources.length === 0 ? (
          <p className="text-sm text-muted-foreground">なし（Web検索なし）</p>
        ) : (
          <ul className="space-y-1 text-sm">
            {result.sources.filter((s) => isHttpUrl(s.url)).map((s, i) => (
              <li key={i}>
                <a href={s.url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 text-primary hover:underline">
                  {s.title || s.url} <ExternalLink className="size-3" aria-hidden />
                </a>
              </li>
            ))}
          </ul>
        )}
      </Section>
      <p className="rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">注意：{result.caveats}</p>
    </div>
  );
}
