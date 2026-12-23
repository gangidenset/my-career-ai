/**
 * 選考ステータス（仕様書 3-2）。
 * DBの enum application_status と値を一致させること。
 */
export const APPLICATION_STATUSES = [
  { value: "interested", label: "気になる求人", stage: "before" },
  { value: "preparing", label: "応募準備中", stage: "before" },
  { value: "applied", label: "応募済み", stage: "in_progress" },
  { value: "screening", label: "書類選考中", stage: "in_progress" },
  { value: "interview_1", label: "一次面接", stage: "in_progress" },
  { value: "interview_2", label: "二次面接", stage: "in_progress" },
  { value: "interview_final", label: "最終面接", stage: "in_progress" },
  { value: "offered", label: "内定", stage: "offered" },
  { value: "declined", label: "辞退", stage: "closed" },
  { value: "rejected", label: "不採用", stage: "closed" },
] as const;

export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number]["value"];
export type StatusStage = (typeof APPLICATION_STATUSES)[number]["stage"];

export const STATUS_STAGES: { value: StatusStage; label: string }[] = [
  { value: "before", label: "応募前" },
  { value: "in_progress", label: "選考中" },
  { value: "offered", label: "内定" },
  { value: "closed", label: "終了" },
];

export function getStatusMeta(status: ApplicationStatus) {
  const meta = APPLICATION_STATUSES.find((s) => s.value === status);
  if (!meta) throw new Error(`Unknown application status: ${status}`);
  return meta;
}

export function isStatusStage(value: unknown): value is StatusStage {
  return STATUS_STAGES.some((stage) => stage.value === value);
}

/** 「応募済み」以降（応募した企業）か */
export function hasApplied(status: ApplicationStatus): boolean {
  return !["interested", "preparing"].includes(status);
}
