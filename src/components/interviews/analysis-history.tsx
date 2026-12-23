import { Badge } from "@/components/ui/badge";
import type { InterviewAnalysisItem } from "@/lib/data/interviews";
import { formatDateTime } from "@/lib/format";

function List({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <div>
      <p className="mb-1 text-xs font-semibold text-navy">{title}</p>
      <ul className="list-disc space-y-1 pl-5">
        {items.map((v, i) => (
          <li key={i}>{v}</li>
        ))}
      </ul>
    </div>
  );
}

const KIND_LABEL = { mock: "模擬面接", reflection: "振り返り", questions: "想定質問" } as const;

/** 面接対策の履歴（模擬面接の評価・振り返り・作成した想定質問） */
export function InterviewAnalysisHistory({ items, stageLabels }: { items: InterviewAnalysisItem[]; stageLabels?: Record<string, string> }) {
  if (items.length === 0) return <p className="text-sm text-muted-foreground">まだ履歴はありません</p>;
  return (
    <ol className="space-y-2" data-testid="interview-history">
      {items.map(({ id, createdAt, stored }, index) => (
        <li key={id}>
          <details className="rounded-lg border px-4 py-3" open={index === 0 && stored.kind !== "questions"}>
            <summary className="flex cursor-pointer flex-wrap items-center gap-2 text-sm">
              <Badge variant={stored.kind === "questions" ? "outline" : "secondary"}>{KIND_LABEL[stored.kind]}</Badge>
              {stageLabels?.[stored.interviewId] ? <span>{stageLabels[stored.interviewId]}</span> : null}
              {stored.kind === "mock" ? <span className="font-semibold">{stored.result.overallScore}点</span> : null}
              <span className="text-xs text-muted-foreground">{formatDateTime(createdAt)}</span>
            </summary>
            <div className="mt-3 space-y-3 text-sm">
              {stored.kind === "mock" ? (
                <>
                  <p>{stored.result.summary}</p>
                  <ol className="space-y-3">
                    {stored.result.items.map((item, i) => (
                      <li key={i} className="space-y-1.5 rounded-md bg-muted/30 p-3">
                        <p className="font-medium">
                          {item.question} <span className="text-xs text-muted-foreground">（{item.score}点）</span>
                        </p>
                        {stored.answers.find((a) => a.question === item.question) ? (
                          <p className="text-xs whitespace-pre-wrap text-muted-foreground">
                            自分の回答：{stored.answers.find((a) => a.question === item.question)?.answer}
                          </p>
                        ) : null}
                        <p>{item.evaluation}</p>
                        <List title="改善ポイント" items={item.improvements} />
                        {item.improvedAnswer ? <p className="text-xs whitespace-pre-wrap">改善例：{item.improvedAnswer}</p> : null}
                      </li>
                    ))}
                  </ol>
                  <List title="次に取り組むこと" items={stored.result.nextFocus} />
                </>
              ) : stored.kind === "reflection" ? (
                <>
                  <p>{stored.result.summary}</p>
                  <List title="良かった点" items={stored.result.goodPoints} />
                  <List title="改善点" items={stored.result.improvements} />
                  <List title="次の選考に向けて準備すること" items={stored.result.nextPreparation} />
                  <List title="次の面接で深掘りされそうな質問" items={stored.result.likelyNextQuestions} />
                </>
              ) : (
                <List title={`作成した想定質問（${stored.result.questions.length}問）`} items={stored.result.questions.map((q) => q.question)} />
              )}
            </div>
          </details>
        </li>
      ))}
    </ol>
  );
}
