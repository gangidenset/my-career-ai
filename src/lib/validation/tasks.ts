import { z } from "zod";

export const TASK_LIMITS = { title: 200, description: 2000 } as const;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `${max}文字以内で入力してください`)
    .transform((v) => (v === "" ? null : v));

const optionalId = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .pipe(z.uuid("応募先が正しくありません").nullable());

const dueDate = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .pipe(
    z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "日付の形式が正しくありません")
      .refine((v) => !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v), "日付が正しくありません")
      .nullable(),
  );

const priority = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : Number(v)))
  .pipe(z.union([z.literal(1), z.literal(2), z.literal(3)], "優先度を選んでください").nullable());

export const taskInputSchema = z.object({
  title: z.string().trim().min(1, "タスクを入力してください").max(TASK_LIMITS.title, `${TASK_LIMITS.title}文字以内で入力してください`),
  description: optionalText(TASK_LIMITS.description),
  dueDate,
  priority,
  applicationId: optionalId,
});
export type TaskInput = z.infer<typeof taskInputSchema>;

export const taskUpdateSchema = taskInputSchema.extend({ id: z.uuid("タスクが正しくありません") });

export const taskToggleSchema = z.object({ id: z.uuid(), done: z.boolean() });
