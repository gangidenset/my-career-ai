"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, LoaderCircle } from "lucide-react";
import { applyExtraction } from "@/app/(app)/profile/document-actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import type { ResumeExtraction } from "@/lib/ai/resume-extraction";
import { cn } from "@/lib/utils";
import type { ProfileBundle } from "@/types/domain";

type CareerDraft = {
  selected: boolean;
  duplicate: boolean;
  kind: "work" | "education";
  organization: string;
  title: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  description: string;
};

type SkillDraft = {
  selected: boolean;
  duplicate: boolean;
  category: "skill" | "certification";
  name: string;
  years: string;
};

type ProfileKey = "fullName" | "age" | "location";

const PROFILE_LABELS: Record<ProfileKey, string> = { fullName: "氏名", age: "年齢", location: "居住地" };

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, "");

function Check_({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <input
      type="checkbox"
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
      aria-label={label}
      className="mt-1 size-4 shrink-0 accent-primary"
    />
  );
}

export function ExtractionReview({
  documentId,
  extraction,
  current,
  alreadyApplied,
}: {
  documentId: string;
  extraction: ResumeExtraction;
  current: ProfileBundle;
  alreadyApplied: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  // 基本情報：現在未設定の項目は初期選択、設定済みは比較表示のみ
  const currentProfile: Record<ProfileKey, string> = {
    fullName: current.profile.fullName ?? "",
    age: current.profile.age?.toString() ?? "",
    location: current.profile.location ?? "",
  };
  const [profile, setProfile] = useState(() =>
    (Object.keys(PROFILE_LABELS) as ProfileKey[])
      .map((key) => {
        const raw = extraction.profile[key === "fullName" ? "full_name" : key];
        const value = raw === null || raw === undefined ? "" : String(raw);
        return { key, value, selected: value !== "" && currentProfile[key] === "" };
      })
      .filter((item) => item.value !== ""),
  );

  const existingCareerKeys = new Set(current.careers.map((c) => `${norm(c.organization)}|${c.startDate ?? ""}`));
  const [careers, setCareers] = useState<CareerDraft[]>(() =>
    extraction.careers.map((c) => {
      const duplicate = existingCareerKeys.has(`${norm(c.organization)}|${c.start_date ?? ""}`);
      return {
        selected: !duplicate,
        duplicate,
        kind: c.kind,
        organization: c.organization,
        title: c.title ?? "",
        startDate: c.start_date ?? "",
        endDate: c.end_date ?? "",
        isCurrent: c.is_current,
        description: c.description ?? "",
      };
    }),
  );

  const existingSkillNames = new Set(current.skills.map((s) => norm(s.name)));
  const [skills, setSkills] = useState<SkillDraft[]>(() =>
    extraction.skills.map((s) => {
      const duplicate = existingSkillNames.has(norm(s.name));
      return {
        selected: !duplicate,
        duplicate,
        category: s.category,
        name: s.name,
        years: s.years?.toString() ?? "",
      };
    }),
  );

  const updateCareer = (i: number, patch: Partial<CareerDraft>) =>
    setCareers((prev) => prev.map((c, idx) => (idx === i ? { ...c, ...patch } : c)));
  const updateSkill = (i: number, patch: Partial<SkillDraft>) =>
    setSkills((prev) => prev.map((s, idx) => (idx === i ? { ...s, ...patch } : s)));

  const selectedCount =
    profile.filter((p) => p.selected).length +
    careers.filter((c) => c.selected).length +
    skills.filter((s) => s.selected).length;

  function submit() {
    setError(null);
    const profilePayload: Record<string, string | number> = {};
    for (const item of profile) {
      if (!item.selected) continue;
      if (item.key === "age") {
        const age = Number(item.value);
        if (!Number.isInteger(age)) {
          setError("年齢は整数で入力してください");
          return;
        }
        profilePayload.age = age;
      } else {
        profilePayload[item.key] = item.value.trim();
      }
    }

    const payload = {
      documentId,
      profile: profilePayload,
      careers: careers
        .filter((c) => c.selected)
        .map((c) => ({
          id: "",
          kind: c.kind,
          organization: c.organization,
          title: c.title,
          startDate: c.startDate,
          endDate: c.isCurrent ? "" : c.endDate,
          isCurrent: c.isCurrent,
          description: c.description,
        })),
      skills: skills
        .filter((s) => s.selected)
        .map((s) => ({ id: "", category: s.category, name: s.name, level: "", years: s.category === "skill" ? s.years : "" })),
    };

    startTransition(async () => {
      const res = await applyExtraction(payload);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      router.push("/profile");
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      {alreadyApplied ? (
        <p className="rounded-lg bg-accent px-4 py-3 text-sm text-accent-foreground">
          この解析結果は一度プロフィールに反映済みです。同じ項目を再度反映すると重複する場合があります。
        </p>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>基本情報</CardTitle>
          <CardDescription>すでに登録済みの項目は、選択した場合のみ上書きします</CardDescription>
        </CardHeader>
        <CardContent>
          {profile.length === 0 ? (
            <p className="text-sm text-muted-foreground">抽出された項目はありません</p>
          ) : (
            <ul className="space-y-3">
              {profile.map((item, i) => (
                <li key={item.key} className="flex gap-3">
                  <Check_
                    checked={item.selected}
                    onChange={(v) => setProfile((prev) => prev.map((p, idx) => (idx === i ? { ...p, selected: v } : p)))}
                    label={`${PROFILE_LABELS[item.key]}を反映する`}
                  />
                  <div className="flex-1 space-y-1">
                    <Label htmlFor={`profile-${item.key}`}>{PROFILE_LABELS[item.key]}</Label>
                    <Input
                      id={`profile-${item.key}`}
                      value={item.value}
                      type={item.key === "age" ? "number" : "text"}
                      onChange={(e) => setProfile((prev) => prev.map((p, idx) => (idx === i ? { ...p, value: e.target.value } : p)))}
                    />
                    {currentProfile[item.key] ? (
                      <p className="text-xs text-muted-foreground">現在の登録内容：{currentProfile[item.key]}</p>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>職歴・学歴（{careers.length}件）</CardTitle>
          <CardDescription>選択した項目を新規追加します。登録済みと思われる項目は初期状態で選択を外しています</CardDescription>
        </CardHeader>
        <CardContent>
          {careers.length === 0 ? (
            <p className="text-sm text-muted-foreground">抽出された項目はありません</p>
          ) : (
            <ul className="space-y-4">
              {careers.map((c, i) => (
                <li key={i} className={cn("flex gap-3 rounded-lg border p-3", !c.selected && "opacity-60")}>
                  <Check_ checked={c.selected} onChange={(v) => updateCareer(i, { selected: v })} label={`${c.organization}を反映する`} />
                  <div className="grid flex-1 gap-2 sm:grid-cols-2">
                    <div className="space-y-1 sm:col-span-2">
                      <Label className="text-xs">
                        {c.kind === "work" ? "会社名" : "学校名"}
                        {c.duplicate ? <span className="text-warning">登録済みの可能性</span> : null}
                      </Label>
                      <Input value={c.organization} onChange={(e) => updateCareer(i, { organization: e.target.value })} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">種類</Label>
                      <NativeSelect value={c.kind} onChange={(e) => updateCareer(i, { kind: e.target.value as CareerDraft["kind"] })}>
                        <NativeSelectOption value="work">職歴</NativeSelectOption>
                        <NativeSelectOption value="education">学歴</NativeSelectOption>
                      </NativeSelect>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">職種・役職／学部</Label>
                      <Input value={c.title} onChange={(e) => updateCareer(i, { title: e.target.value })} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">開始年月</Label>
                      <Input type="month" value={c.startDate} onChange={(e) => updateCareer(i, { startDate: e.target.value })} />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">終了年月</Label>
                      <Input type="month" value={c.endDate} disabled={c.isCurrent} onChange={(e) => updateCareer(i, { endDate: e.target.value })} />
                    </div>
                    <label className="flex items-center gap-2 text-xs sm:col-span-2">
                      <input type="checkbox" checked={c.isCurrent} onChange={(e) => updateCareer(i, { isCurrent: e.target.checked })} className="size-4 accent-primary" />
                      現在も在籍・在学中
                    </label>
                    {c.kind === "work" ? (
                      <div className="space-y-1 sm:col-span-2">
                        <Label className="text-xs">業務内容・実績</Label>
                        <Textarea rows={3} value={c.description} onChange={(e) => updateCareer(i, { description: e.target.value })} />
                      </div>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>スキル・資格（{skills.length}件）</CardTitle>
          <CardDescription>登録済みと同名の項目は反映時にスキップされます</CardDescription>
        </CardHeader>
        <CardContent>
          {skills.length === 0 ? (
            <p className="text-sm text-muted-foreground">抽出された項目はありません</p>
          ) : (
            <ul className="space-y-2">
              {skills.map((s, i) => (
                <li key={i} className={cn("flex items-center gap-3", !s.selected && "opacity-60")}>
                  <Check_ checked={s.selected} onChange={(v) => updateSkill(i, { selected: v })} label={`${s.name}を反映する`} />
                  <Input aria-label="名称" value={s.name} onChange={(e) => updateSkill(i, { name: e.target.value })} className="flex-1" />
                  <NativeSelect aria-label="種類" value={s.category} onChange={(e) => updateSkill(i, { category: e.target.value as SkillDraft["category"] })} className="w-28">
                    <NativeSelectOption value="skill">スキル</NativeSelectOption>
                    <NativeSelectOption value="certification">資格</NativeSelectOption>
                  </NativeSelect>
                  {s.category === "skill" ? (
                    <Input aria-label="経験年数" type="number" step={0.5} min={0} value={s.years} onChange={(e) => updateSkill(i, { years: e.target.value })} placeholder="年数" className="w-20" />
                  ) : (
                    <span className="w-20" />
                  )}
                  {s.duplicate ? <span className="hidden text-xs text-warning sm:inline">登録済み</span> : null}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {error ? (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <div className="sticky bottom-20 flex items-center justify-between gap-3 rounded-xl border bg-background p-3 shadow-lg shadow-navy/5 md:bottom-4">
        <p className="text-sm text-muted-foreground">{selectedCount}件を選択中</p>
        <Button onClick={submit} disabled={pending || selectedCount === 0}>
          {pending ? <LoaderCircle className="animate-spin" /> : <Check />}
          選択した項目をプロフィールに反映
        </Button>
      </div>
    </div>
  );
}
