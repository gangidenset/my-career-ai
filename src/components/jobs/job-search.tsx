"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CircleAlert, ExternalLink, LoaderCircle, Plus, Search } from "lucide-react";
import {
  getJobSearchPrompt,
  parseJobSearchAnswer,
  registerSearchResults,
  type SearchResultItem,
} from "@/app/(app)/jobs/actions";
import { ExternalAiSteps } from "@/components/ai/external-ai-steps";
import { MatchScore } from "@/components/jobs/match-score";
import { FormField } from "@/components/profile/form-field";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { formatDateTime, formatSalaryRange } from "@/lib/format";
import { formDataToObject } from "@/lib/validation/profile";

export type SearchDefaults = {
  jobTypes: string[];
  locations: string[];
  salaryMin: number | null;
  skills: string[];
};

function safeDate(value: string): string {
  const t = Date.parse(value);
  return Number.isNaN(t) ? value : formatDateTime(new Date(t).toISOString());
}

/**
 * AI求人検索。希望条件から、Web検索ができるAIに貼り付けるプロンプトを作り、
 * 回答（JSON）の求人から選んだものだけを「気になる求人」として登録する。
 */
export function JobSearch({ enabled, defaults }: { enabled: boolean; defaults: SearchDefaults }) {
  const router = useRouter();
  const [prompt, setPrompt] = useState<string | null>(null);
  const [results, setResults] = useState<SearchResultItem[] | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function makePrompt(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const conditions = formDataToObject(new FormData(event.currentTarget));
    setError(null);
    startTransition(async () => {
      const res = await getJobSearchPrompt(conditions);
      if (!res.ok || !res.data) {
        setError(res.ok ? "プロンプトを作成できませんでした" : res.error);
        return;
      }
      setPrompt(res.data.prompt);
      setResults(null);
    });
  }

  async function onAnswer(answer: string) {
    const res = await parseJobSearchAnswer(answer);
    if (res.ok && res.data) {
      setResults(res.data.results);
      setNote(res.data.note);
      setSelected(new Set());
      setPrompt(null);
    }
    return res;
  }

  function register() {
    if (!results) return;
    setError(null);
    startTransition(async () => {
      const items = results.filter((_, i) => selected.has(i)).map((r) => ({ ...r, urlValid: undefined }));
      const res = await registerSearchResults(items);
      if (res.ok) router.push("/jobs");
      else setError(res.error);
    });
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>検索条件</CardTitle>
          <CardDescription>希望条件をもとに入力しています。複数ある場合は「、」で区切ります。</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={makePrompt} className="space-y-4">
            <fieldset disabled={!enabled || pending} className="grid gap-4 sm:grid-cols-2">
              <FormField id="jobTypes" label="職種">
                <Input id="jobTypes" name="jobTypes" defaultValue={defaults.jobTypes.join("、")} />
              </FormField>
              <FormField id="locations" label="勤務地">
                <Input id="locations" name="locations" defaultValue={defaults.locations.join("、")} />
              </FormField>
              <FormField id="salaryMin" label="年収（万円以上）">
                <Input id="salaryMin" name="salaryMin" type="number" min={0} inputMode="numeric" defaultValue={defaults.salaryMin ?? ""} />
              </FormField>
              <FormField id="employmentType" label="雇用形態">
                <Input id="employmentType" name="employmentType" defaultValue="正社員" />
              </FormField>
              <FormField id="remote" label="リモートワーク">
                <Input id="remote" name="remote" placeholder="例：週3日以上リモート" />
              </FormField>
              <FormField id="requiredSkills" label="必須スキル（自分が持っているもの）">
                <Input id="requiredSkills" name="requiredSkills" defaultValue={defaults.skills.slice(0, 10).join("、")} />
              </FormField>
              <FormField id="preferredSkills" label="歓迎スキル">
                <Input id="preferredSkills" name="preferredSkills" />
              </FormField>
              <FormField id="notes" label="その他の希望">
                <Textarea id="notes" name="notes" rows={2} maxLength={1000} />
              </FormField>
            </fieldset>
            <div className="flex justify-end">
              <Button type="submit" disabled={!enabled || pending}>
                {pending && !results ? <LoaderCircle className="animate-spin" /> : <Search />}
                検索用のプロンプトを作成
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {prompt ? (
        <Card>
          <CardHeader>
            <CardTitle>AIに検索してもらう</CardTitle>
            <CardDescription>Web検索ができるAI（検索機能をオンにしたChatGPT・Gemini・Claude など）を使ってください。</CardDescription>
          </CardHeader>
          <CardContent>
            <ExternalAiSteps
              prompt={prompt}
              answerHint="AIが出力したJSONを貼り付けてください。まだ何も登録されません。"
              saveLabel="検索結果を読み込む"
              onSave={onAnswer}
              onCancel={() => setPrompt(null)}
            />
          </CardContent>
        </Card>
      ) : null}

      {results ? (
        <Card>
          <CardHeader>
            <CardTitle>検索結果（{results.length}件）</CardTitle>
            <CardDescription>
              AIが見つけた求人です。内容が古い・誤っている可能性があるため、求人ページを開いて確認してから登録してください。
            </CardDescription>
            {note ? <p className="rounded-md bg-muted px-3 py-2 text-sm">{note}</p> : null}
          </CardHeader>
          <CardContent className="space-y-4">
            {results.length === 0 ? (
              <p className="text-sm text-muted-foreground">求人は見つかりませんでした。</p>
            ) : (
              <ul className="divide-y" data-testid="search-results">
                {results.map((r, i) => (
                  <li key={i} className="flex gap-3 py-4">
                    <input
                      type="checkbox"
                      id={`result-${i}`}
                      className="mt-1 size-4 accent-primary"
                      disabled={!r.urlValid}
                      checked={selected.has(i)}
                      onChange={(e) =>
                        setSelected((prev) => {
                          const next = new Set(prev);
                          if (e.target.checked) next.add(i);
                          else next.delete(i);
                          return next;
                        })
                      }
                    />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <label htmlFor={`result-${i}`} className="block">
                        <span className="text-xs text-muted-foreground">{r.companyName}</span>
                        <span className="block font-medium">{r.title}</span>
                      </label>
                      <p className="text-sm text-muted-foreground">
                        {r.location ?? "勤務地不明"} ・ {formatSalaryRange(r.salaryMin, r.salaryMax)}
                      </p>
                      <MatchScore score={r.fitScore} />
                      <p className="text-sm">{r.reason}</p>
                      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        {r.urlValid ? (
                          <a href={r.url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 text-primary hover:underline">
                            求人ページを開く <ExternalLink className="size-3" aria-hidden />
                          </a>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-destructive">
                            <CircleAlert className="size-3" aria-hidden /> URLが正しくないため登録できません
                          </span>
                        )}
                        <span>出典：{r.source}</span>
                        <span>取得：{safeDate(r.fetchedAt)}</span>
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {error ? (
              <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {error}
              </p>
            ) : null}
            <div className="flex justify-end">
              <Button type="button" onClick={register} disabled={pending || selected.size === 0}>
                {pending ? <LoaderCircle className="animate-spin" /> : <Plus />}
                選んだ{selected.size}件を「気になる求人」に登録
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {error && !results ? (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
