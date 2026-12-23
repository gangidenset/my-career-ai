import type { ReactNode } from "react";
import {
  ArrowUpRight,
  Compass,
  Flag,
  Gauge,
  ListChecks,
  Map as MapIcon,
  Sparkles,
  ThumbsUp,
  TrendingUp,
  TriangleAlert,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { CareerAnalysisResult } from "@/lib/agent/career-analysis";
import { formatSalaryRange } from "@/lib/format";

const FIT_LABEL = { high: "適性 高", medium: "適性 中", low: "適性 低" } as const;

function Section({ icon: Icon, title, children }: { icon: typeof Sparkles; title: string; children: ReactNode }) {
  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Icon className="size-4 text-primary" aria-hidden />
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="text-sm leading-relaxed">{children}</CardContent>
    </Card>
  );
}

/** キャリア分析の結果表示（長い分析はセクションに分ける：仕様書7章） */
export function CareerAnalysisView({ result }: { result: CareerAnalysisResult }) {
  return (
    <div className="space-y-4">
      <Card className="border-primary/30 bg-accent/40">
        <CardContent className="flex gap-3 text-sm leading-relaxed">
          <Sparkles className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
          <p>{result.summary}</p>
        </CardContent>
      </Card>

      <Section icon={Compass} title="職歴の分析">
        <p className="whitespace-pre-wrap">{result.careerReview}</p>
      </Section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section icon={ThumbsUp} title="強み">
          <ul className="space-y-3">
            {result.strengths.map((s, i) => (
              <li key={i}>
                <p className="font-medium">{s.title}</p>
                <p className="text-muted-foreground">{s.detail}</p>
              </li>
            ))}
          </ul>
        </Section>
        <Section icon={TriangleAlert} title="弱み・伸ばすべき点">
          <ul className="space-y-3">
            {result.weaknesses.map((s, i) => (
              <li key={i}>
                <p className="font-medium">{s.title}</p>
                <p className="text-muted-foreground">{s.detail}</p>
                <p className="mt-1 text-xs">
                  <span className="font-medium text-primary">改善策：</span>
                  {s.improvement}
                </p>
              </li>
            ))}
          </ul>
        </Section>
      </div>

      <Section icon={ListChecks} title="スキルの棚卸し">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="py-2 pr-3 font-medium">スキル・経験</th>
                <th className="py-2 pr-3 font-medium">習熟度</th>
                <th className="py-2 font-medium">根拠</th>
              </tr>
            </thead>
            <tbody>
              {result.skillInventory.map((s, i) => (
                <tr key={i} className="border-b last:border-0 align-top">
                  <td className="py-2 pr-3 font-medium">{s.name}</td>
                  <td className="py-2 pr-3 whitespace-nowrap">
                    <Badge variant="secondary">{s.level}</Badge>
                  </td>
                  <td className="py-2 text-muted-foreground">{s.evidence}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section icon={Gauge} title="市場価値の推定（参考値）">
          <p className="text-2xl font-semibold text-navy">
            {result.marketValue.salaryMin === null && result.marketValue.salaryMax === null
              ? "推定できません"
              : formatSalaryRange(result.marketValue.salaryMin, result.marketValue.salaryMax)}
          </p>
          <p className="mt-2">{result.marketValue.rationale}</p>
          <p className="mt-2 rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">{result.marketValue.caveats}</p>
        </Section>
        <Section icon={ArrowUpRight} title="適性職種">
          <ul className="space-y-3">
            {result.suitableRoles.map((r, i) => (
              <li key={i}>
                <p className="flex flex-wrap items-center gap-2 font-medium">
                  {r.role}
                  <Badge variant={r.fit === "high" ? "default" : "secondary"}>{FIT_LABEL[r.fit]}</Badge>
                </p>
                <p className="text-muted-foreground">{r.reason}</p>
              </li>
            ))}
          </ul>
        </Section>
      </div>

      <Section icon={TrendingUp} title="年収アップの方向性">
        <ul className="space-y-3">
          {result.salaryUpDirections.map((d, i) => (
            <li key={i}>
              <p className="font-medium">{d.title}</p>
              <p className="text-muted-foreground">{d.detail}</p>
            </li>
          ))}
        </ul>
      </Section>

      <Section icon={MapIcon} title="キャリアロードマップ">
        <ol className="space-y-4">
          {result.roadmap.map((step, i) => (
            <li key={i} className="border-l-2 border-primary/30 pl-4">
              <p className="text-xs font-medium text-primary">{step.period}</p>
              <p className="font-medium">{step.goal}</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-5 text-muted-foreground">
                {step.actions.map((a, j) => (
                  <li key={j}>{a}</li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      </Section>

      <Section icon={Flag} title="次にやること">
        <ol className="list-decimal space-y-1 pl-5">
          {result.nextActions.map((a, i) => (
            <li key={i}>{a}</li>
          ))}
        </ol>
        {result.missingInfo.length > 0 ? (
          <div className="mt-4 rounded-md bg-muted px-3 py-2 text-xs">
            <p className="font-medium">分析の精度を上げるために登録すると良い情報</p>
            <ul className="mt-1 list-disc pl-4 text-muted-foreground">
              {result.missingInfo.map((m, i) => (
                <li key={i}>{m}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </Section>
    </div>
  );
}
