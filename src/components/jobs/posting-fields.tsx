import { errorProps, FormField } from "@/components/profile/form-field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { APPLICATION_STATUSES } from "@/lib/constants/application-status";

export type PostingDefaults = {
  companyName?: string | null;
  industry?: string | null;
  websiteUrl?: string | null;
  title?: string | null;
  url?: string | null;
  source?: string | null;
  location?: string | null;
  employmentType?: string | null;
  remotePolicy?: string | null;
  salaryMin?: number | null;
  salaryMax?: number | null;
  requiredSkills?: string[];
  preferredSkills?: string[];
  description?: string | null;
};

const v = (value: string | number | null | undefined) => (value === null || value === undefined ? "" : String(value));

/** 企業・求人情報の入力欄（新規登録・編集で共通） */
export function PostingFields({ defaults = {}, errors = {} }: { defaults?: PostingDefaults; errors?: Record<string, string> }) {
  const e = errors;
  return (
    <div className="space-y-5">
      <fieldset className="space-y-4">
        <legend className="mb-2 text-sm font-semibold text-navy">企業</legend>
        <FormField id="companyName" label="企業名" required error={e.companyName}>
          <Input id="companyName" name="companyName" defaultValue={v(defaults.companyName)} maxLength={200} required {...errorProps("companyName", e.companyName)} />
        </FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField id="industry" label="業界" error={e.industry}>
            <Input id="industry" name="industry" defaultValue={v(defaults.industry)} maxLength={100} {...errorProps("industry", e.industry)} />
          </FormField>
          <FormField id="websiteUrl" label="企業サイト" error={e.websiteUrl}>
            <Input id="websiteUrl" name="websiteUrl" type="url" inputMode="url" placeholder="https://" defaultValue={v(defaults.websiteUrl)} {...errorProps("websiteUrl", e.websiteUrl)} />
          </FormField>
        </div>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="mb-2 text-sm font-semibold text-navy">求人</legend>
        <FormField id="title" label="求人タイトル・職種" required error={e.title}>
          <Input id="title" name="title" defaultValue={v(defaults.title)} maxLength={200} required {...errorProps("title", e.title)} />
        </FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField id="url" label="求人URL" error={e.url}>
            <Input id="url" name="url" type="url" inputMode="url" placeholder="https://" defaultValue={v(defaults.url)} {...errorProps("url", e.url)} />
          </FormField>
          <FormField id="source" label="出典" hint="未入力ならURLのサイト名（URLもなければ「手動登録」）" error={e.source}>
            <Input id="source" name="source" defaultValue={v(defaults.source)} maxLength={200} {...errorProps("source", e.source)} />
          </FormField>
          <FormField id="location" label="勤務地" error={e.location}>
            <Input id="location" name="location" defaultValue={v(defaults.location)} maxLength={200} {...errorProps("location", e.location)} />
          </FormField>
          <FormField id="employmentType" label="雇用形態" error={e.employmentType}>
            <Input id="employmentType" name="employmentType" placeholder="正社員" defaultValue={v(defaults.employmentType)} maxLength={100} {...errorProps("employmentType", e.employmentType)} />
          </FormField>
          <FormField id="remotePolicy" label="リモートワーク" error={e.remotePolicy}>
            <Input id="remotePolicy" name="remotePolicy" placeholder="週3日リモート" defaultValue={v(defaults.remotePolicy)} maxLength={200} {...errorProps("remotePolicy", e.remotePolicy)} />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField id="salaryMin" label="年収 下限（万円）" error={e.salaryMin}>
              <Input id="salaryMin" name="salaryMin" type="number" min={0} inputMode="numeric" defaultValue={v(defaults.salaryMin)} {...errorProps("salaryMin", e.salaryMin)} />
            </FormField>
            <FormField id="salaryMax" label="上限（万円）" error={e.salaryMax}>
              <Input id="salaryMax" name="salaryMax" type="number" min={0} inputMode="numeric" defaultValue={v(defaults.salaryMax)} {...errorProps("salaryMax", e.salaryMax)} />
            </FormField>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField id="requiredSkills" label="必須スキル" hint="「、」または改行で区切る" error={e.requiredSkills}>
            <Textarea id="requiredSkills" name="requiredSkills" rows={3} defaultValue={(defaults.requiredSkills ?? []).join("\n")} {...errorProps("requiredSkills", e.requiredSkills)} />
          </FormField>
          <FormField id="preferredSkills" label="歓迎スキル" hint="「、」または改行で区切る" error={e.preferredSkills}>
            <Textarea id="preferredSkills" name="preferredSkills" rows={3} defaultValue={(defaults.preferredSkills ?? []).join("\n")} {...errorProps("preferredSkills", e.preferredSkills)} />
          </FormField>
        </div>
        <FormField id="description" label="仕事内容・詳細" error={e.description}>
          <Textarea id="description" name="description" rows={5} defaultValue={v(defaults.description)} maxLength={30000} {...errorProps("description", e.description)} />
        </FormField>
      </fieldset>
    </div>
  );
}

/** 選考ステータスの選択肢 */
export function StatusSelect({ id = "status", defaultValue = "interested", error }: { id?: string; defaultValue?: string; error?: string }) {
  return (
    <NativeSelect id={id} name="status" defaultValue={defaultValue} className="w-full" {...errorProps(id, error)}>
      {APPLICATION_STATUSES.map((s) => (
        <NativeSelectOption key={s.value} value={s.value}>
          {s.label}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  );
}

/** 優先度（1〜5）の選択肢 */
export function PrioritySelect({ id = "priority", defaultValue = "", error }: { id?: string; defaultValue?: string; error?: string }) {
  return (
    <NativeSelect id={id} name="priority" defaultValue={defaultValue} className="w-full" {...errorProps(id, error)}>
      <NativeSelectOption value="">未設定</NativeSelectOption>
      <NativeSelectOption value="5">5（最優先）</NativeSelectOption>
      <NativeSelectOption value="4">4</NativeSelectOption>
      <NativeSelectOption value="3">3</NativeSelectOption>
      <NativeSelectOption value="2">2</NativeSelectOption>
      <NativeSelectOption value="1">1（低い）</NativeSelectOption>
    </NativeSelect>
  );
}
