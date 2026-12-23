"use client";

import { useState } from "react";
import { Pencil, Plus } from "lucide-react";
import {
  deleteCareer,
  deleteSkill,
  saveBasicInfo,
  saveCareer,
  savePreferences,
  saveSkill,
} from "@/app/(app)/profile/actions";
import { ActionDialog } from "@/components/profile/action-dialog";
import { ConfirmDelete } from "@/components/profile/confirm-delete";
import { FormField } from "@/components/profile/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import type { CareerHistory, Profile, Skill } from "@/types/domain";

const errorProps = (id: string, error?: string) =>
  error ? { "aria-invalid": true, "aria-describedby": `${id}-error` } : {};

// DialogTrigger（asChild）が渡す onClick・ref などをボタンまで届けるため、props をそのまま渡す
function EditButton({ label = "編集", ...props }: { label?: string } & React.ComponentProps<typeof Button>) {
  return (
    <Button variant="outline" size="sm" {...props}>
      <Pencil /> {label}
    </Button>
  );
}

function AddButton({ label, ...props }: { label: string } & React.ComponentProps<typeof Button>) {
  return (
    <Button variant="outline" size="sm" {...props}>
      <Plus /> {label}
    </Button>
  );
}

export function BasicInfoDialog({ profile }: { profile: Profile }) {
  return (
    <ActionDialog trigger={<EditButton />} title="基本情報を編集" action={saveBasicInfo}>
      {(e) => (
        <>
          <FormField id="fullName" label="氏名" error={e.fullName}>
            <Input id="fullName" name="fullName" defaultValue={profile.fullName ?? ""} maxLength={100} autoComplete="name" {...errorProps("fullName", e.fullName)} />
          </FormField>
          <FormField id="age" label="年齢" error={e.age}>
            <Input id="age" name="age" type="number" inputMode="numeric" min={15} max={100} defaultValue={profile.age ?? ""} className="w-28" {...errorProps("age", e.age)} />
          </FormField>
          <FormField id="location" label="居住地" error={e.location} hint="都道府県・市区町村まで（番地は不要です）">
            <Input id="location" name="location" defaultValue={profile.location ?? ""} maxLength={100} {...errorProps("location", e.location)} />
          </FormField>
        </>
      )}
    </ActionDialog>
  );
}

export function PreferencesDialog({ profile }: { profile: Profile }) {
  return (
    <ActionDialog trigger={<EditButton />} title="希望条件を編集" action={savePreferences}>
      {(e) => (
        <>
          <FormField id="desiredJobTypes" label="希望職種" error={e.desiredJobTypes} hint="複数ある場合は「、」または改行で区切ってください">
            <Input id="desiredJobTypes" name="desiredJobTypes" defaultValue={profile.desiredJobTypes.join("、")} {...errorProps("desiredJobTypes", e.desiredJobTypes)} />
          </FormField>
          <FormField id="desiredLocations" label="希望勤務地" error={e.desiredLocations} hint="例：東京都、フルリモート">
            <Input id="desiredLocations" name="desiredLocations" defaultValue={profile.desiredLocations.join("、")} {...errorProps("desiredLocations", e.desiredLocations)} />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField id="desiredSalaryMin" label="希望年収（下限・万円）" error={e.desiredSalaryMin}>
              <Input id="desiredSalaryMin" name="desiredSalaryMin" type="number" inputMode="numeric" min={0} defaultValue={profile.desiredSalaryMin ?? ""} {...errorProps("desiredSalaryMin", e.desiredSalaryMin)} />
            </FormField>
            <FormField id="desiredSalaryMax" label="希望年収（上限・万円）" error={e.desiredSalaryMax}>
              <Input id="desiredSalaryMax" name="desiredSalaryMax" type="number" inputMode="numeric" min={0} defaultValue={profile.desiredSalaryMax ?? ""} {...errorProps("desiredSalaryMax", e.desiredSalaryMax)} />
            </FormField>
          </div>
          <FormField id="jobChangeReason" label="転職理由" error={e.jobChangeReason}>
            <Textarea id="jobChangeReason" name="jobChangeReason" rows={4} maxLength={4000} defaultValue={profile.jobChangeReason ?? ""} {...errorProps("jobChangeReason", e.jobChangeReason)} />
          </FormField>
          <FormField id="priorities" label="転職で重視する条件" error={e.priorities} hint="優先度の高い順に「、」または改行で区切ってください">
            <Textarea id="priorities" name="priorities" rows={3} defaultValue={profile.priorities.join("\n")} {...errorProps("priorities", e.priorities)} />
          </FormField>
        </>
      )}
    </ActionDialog>
  );
}

function CareerFields({ career, kind, e }: { career?: CareerHistory; kind: CareerHistory["kind"]; e: Record<string, string> }) {
  const [isCurrent, setIsCurrent] = useState(career?.isCurrent ?? false);
  const isWork = kind === "work";
  return (
    <>
      <input type="hidden" name="id" value={career?.id ?? ""} />
      <input type="hidden" name="kind" value={kind} />
      <FormField id="organization" label={isWork ? "会社名" : "学校名"} error={e.organization} required>
        <Input id="organization" name="organization" defaultValue={career?.organization ?? ""} maxLength={200} {...errorProps("organization", e.organization)} />
      </FormField>
      <FormField id="title" label={isWork ? "職種・役職" : "学部・学科・卒業区分"} error={e.title}>
        <Input id="title" name="title" defaultValue={career?.title ?? ""} maxLength={200} {...errorProps("title", e.title)} />
      </FormField>
      <div className="grid grid-cols-2 gap-3">
        <FormField id="startDate" label="開始年月" error={e.startDate}>
          <Input id="startDate" name="startDate" type="month" defaultValue={career?.startDate ?? ""} {...errorProps("startDate", e.startDate)} />
        </FormField>
        <FormField id="endDate" label="終了年月" error={e.endDate}>
          <Input id="endDate" name="endDate" type="month" defaultValue={career?.endDate ?? ""} disabled={isCurrent} {...errorProps("endDate", e.endDate)} />
        </FormField>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="isCurrent"
          checked={isCurrent}
          onChange={(event) => setIsCurrent(event.target.checked)}
          className="size-4 accent-primary"
        />
        {isWork ? "現在も在籍中" : "現在も在学中"}
      </label>
      {isWork ? (
        <FormField id="description" label="業務内容・実績" error={e.description}>
          <Textarea id="description" name="description" rows={5} maxLength={4000} defaultValue={career?.description ?? ""} {...errorProps("description", e.description)} />
        </FormField>
      ) : null}
    </>
  );
}

export function CareerDialog({ career, kind }: { career?: CareerHistory; kind: CareerHistory["kind"] }) {
  const label = kind === "work" ? "職歴" : "学歴";
  return (
    <ActionDialog
      trigger={career ? <Button variant="ghost" size="icon-sm" aria-label={`${label}を編集`}><Pencil /></Button> : <AddButton label={`${label}を追加`} />}
      title={career ? `${label}を編集` : `${label}を追加`}
      action={saveCareer}
    >
      {(e) => <CareerFields career={career} kind={kind} e={e} />}
    </ActionDialog>
  );
}

export function DeleteCareerButton({ career }: { career: CareerHistory }) {
  return (
    <ConfirmDelete
      label={career.kind === "work" ? "職歴" : "学歴"}
      description={`「${career.organization}」を削除します。この操作は元に戻せません。`}
      onConfirm={() => deleteCareer(career.id)}
    />
  );
}

function SkillFields({ skill, category, e }: { skill?: Skill; category: Skill["category"]; e: Record<string, string> }) {
  const isSkill = category === "skill";
  return (
    <>
      <input type="hidden" name="id" value={skill?.id ?? ""} />
      <input type="hidden" name="category" value={category} />
      <FormField id="name" label={isSkill ? "スキル名" : "資格名"} error={e.name} required>
        <Input id="name" name="name" defaultValue={skill?.name ?? ""} maxLength={100} {...errorProps("name", e.name)} />
      </FormField>
      {isSkill ? (
        <div className="grid grid-cols-2 gap-3">
          <FormField id="years" label="経験年数" error={e.years} hint="0.5年単位">
            <Input id="years" name="years" type="number" inputMode="decimal" min={0} max={60} step={0.5} defaultValue={skill?.years ?? ""} {...errorProps("years", e.years)} />
          </FormField>
          <FormField id="level" label="習熟度" error={e.level}>
            <NativeSelect id="level" name="level" defaultValue={skill?.level?.toString() ?? ""} {...errorProps("level", e.level)}>
              <NativeSelectOption value="">未設定</NativeSelectOption>
              <NativeSelectOption value="1">1：基礎知識</NativeSelectOption>
              <NativeSelectOption value="2">2：補助があれば実務可</NativeSelectOption>
              <NativeSelectOption value="3">3：単独で実務可</NativeSelectOption>
              <NativeSelectOption value="4">4：指導・設計ができる</NativeSelectOption>
              <NativeSelectOption value="5">5：専門家レベル</NativeSelectOption>
            </NativeSelect>
          </FormField>
        </div>
      ) : null}
    </>
  );
}

export function SkillDialog({ skill, category }: { skill?: Skill; category: Skill["category"] }) {
  const label = category === "skill" ? "スキル" : "資格";
  return (
    <ActionDialog
      trigger={skill ? <Button variant="ghost" size="icon-sm" aria-label={`${skill.name}を編集`}><Pencil /></Button> : <AddButton label={`${label}を追加`} />}
      title={skill ? `${label}を編集` : `${label}を追加`}
      action={saveSkill}
    >
      {(e) => <SkillFields skill={skill} category={category} e={e} />}
    </ActionDialog>
  );
}

export function DeleteSkillButton({ skill }: { skill: Skill }) {
  return (
    <ConfirmDelete
      label={skill.category === "skill" ? "スキル" : "資格"}
      description={`「${skill.name}」を削除します。`}
      onConfirm={() => deleteSkill(skill.id)}
    />
  );
}
