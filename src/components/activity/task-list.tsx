"use client";

import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import { Bot, Circle, CircleCheck, Pencil, Plus } from "lucide-react";
import { ActionDialog } from "@/components/profile/action-dialog";
import { ConfirmDelete } from "@/components/profile/confirm-delete";
import { errorProps, FormField } from "@/components/profile/form-field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { createTask, deleteTask, setTaskDone, updateTask } from "@/app/(app)/activity/actions";
import { relativeDayLabel } from "@/lib/activity/dates";
import { isOverdue, TASK_PRIORITIES, taskPriorityLabel } from "@/lib/activity/tasks";
import { formatDate } from "@/lib/format";
import { TASK_LIMITS } from "@/lib/validation/tasks";
import { cn } from "@/lib/utils";
import type { Task } from "@/types/domain";

export type ApplicationOption = { id: string; label: string };

function TaskFields({ e, task, applications, defaultApplicationId }: { e: Record<string, string>; task?: Task; applications: ApplicationOption[]; defaultApplicationId?: string }) {
  const id = (name: string) => (task ? `${name}-${task.id}` : name);
  return (
    <>
      {task ? <input type="hidden" name="id" value={task.id} /> : null}
      <FormField id={id("title")} label="タスク" required error={e.title}>
        <Input id={id("title")} name="title" defaultValue={task?.title} maxLength={TASK_LIMITS.title} {...errorProps(id("title"), e.title)} />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id={id("dueDate")} label="期限" error={e.dueDate}>
          <Input id={id("dueDate")} name="dueDate" type="date" defaultValue={task?.dueDate ?? ""} {...errorProps(id("dueDate"), e.dueDate)} />
        </FormField>
        <FormField id={id("priority")} label="優先度" error={e.priority}>
          <NativeSelect id={id("priority")} name="priority" defaultValue={String(task?.priority ?? 2)} className="w-full" {...errorProps(id("priority"), e.priority)}>
            <NativeSelectOption value="">なし</NativeSelectOption>
            {TASK_PRIORITIES.map((p) => (
              <NativeSelectOption key={p.value} value={String(p.value)}>
                {p.label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </FormField>
      </div>
      <FormField id={id("applicationId")} label="応募先" error={e.applicationId}>
        <NativeSelect
          id={id("applicationId")}
          name="applicationId"
          defaultValue={task?.applicationId ?? defaultApplicationId ?? ""}
          className="w-full"
          {...errorProps(id("applicationId"), e.applicationId)}
        >
          <NativeSelectOption value="">なし</NativeSelectOption>
          {applications.map((a) => (
            <NativeSelectOption key={a.id} value={a.id}>
              {a.label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </FormField>
      <FormField id={id("description")} label="メモ" error={e.description}>
        <Textarea id={id("description")} name="description" rows={3} defaultValue={task?.description ?? ""} maxLength={TASK_LIMITS.description} {...errorProps(id("description"), e.description)} />
      </FormField>
    </>
  );
}

export function AddTaskDialog({ applications, enabled, defaultApplicationId, size = "sm" }: { applications: ApplicationOption[]; enabled: boolean; defaultApplicationId?: string; size?: "sm" | "default" }) {
  if (!enabled) {
    return (
      <Button size={size} disabled title="デモモードでは追加できません">
        <Plus /> タスクを追加
      </Button>
    );
  }
  return (
    <ActionDialog
      title="タスクを追加"
      action={createTask}
      submitLabel="追加"
      trigger={
        <Button size={size}>
          <Plus /> タスクを追加
        </Button>
      }
    >
      {(e) => <TaskFields e={e} applications={applications} defaultApplicationId={defaultApplicationId} />}
    </ActionDialog>
  );
}

function TaskRow({ task, today, editable, applications, compact }: { task: Task; today: string; editable: boolean; applications: ApplicationOption[]; compact: boolean }) {
  const [optimisticDone, setOptimisticDone] = useOptimistic(task.done);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const overdue = isOverdue({ ...task, done: optimisticDone }, today);
  const priority = taskPriorityLabel(task.priority);

  function toggle() {
    setError(null);
    startTransition(async () => {
      setOptimisticDone(!optimisticDone);
      const res = await setTaskDone({ id: task.id, done: !optimisticDone });
      if (!res.ok) setError(res.error);
    });
  }

  const Icon = optimisticDone ? CircleCheck : Circle;
  return (
    <li className="flex gap-3 py-3 first:pt-0 last:pb-0" data-testid="task-item">
      {editable ? (
        <button
          type="button"
          onClick={toggle}
          className="mt-0.5 h-fit shrink-0 rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          aria-label={optimisticDone ? `「${task.title}」を未完了に戻す` : `「${task.title}」を完了にする`}
          aria-pressed={optimisticDone}
        >
          <Icon className={cn("size-5", optimisticDone ? "text-success" : "text-muted-foreground/60 hover:text-primary")} aria-hidden />
        </button>
      ) : (
        <Icon className={cn("mt-0.5 size-5 shrink-0", optimisticDone ? "text-success" : "text-muted-foreground/60")} aria-label={optimisticDone ? "完了" : "未完了"} />
      )}
      <div className="min-w-0 flex-1">
        <p className={cn("text-sm break-words", optimisticDone && "text-muted-foreground line-through")}>{task.title}</p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          {task.dueDate ? (
            <span className={cn(overdue && "font-medium text-destructive")}>
              期限 {formatDate(task.dueDate)}
              {!optimisticDone ? `（${relativeDayLabel(task.dueDate, today)}）` : ""}
            </span>
          ) : (
            <span>期限なし</span>
          )}
          {priority && !optimisticDone ? <span>優先度 {priority}</span> : null}
          {task.relatedCompany && task.applicationId ? (
            <Link href={`/jobs/${task.applicationId}`} className="text-primary hover:underline">
              {task.relatedCompany}
            </Link>
          ) : task.relatedCompany ? (
            <span>{task.relatedCompany}</span>
          ) : null}
          {task.source === "ai" ? (
            <Badge variant="secondary" className="gap-1 px-1.5 py-0 text-[10px]">
              <Bot className="size-3" aria-hidden />
              AIの提案
            </Badge>
          ) : null}
        </p>
        {!compact && task.description ? <p className="mt-1 text-xs whitespace-pre-wrap text-muted-foreground">{task.description}</p> : null}
        {error ? (
          <p role="alert" className="mt-1 text-xs text-destructive">
            {error}
          </p>
        ) : null}
      </div>
      {editable && !compact ? (
        <div className="flex shrink-0 items-start gap-1">
          <ActionDialog
            title="タスクを編集"
            action={updateTask}
            trigger={
              <Button variant="ghost" size="icon-sm" aria-label={`「${task.title}」を編集`}>
                <Pencil />
              </Button>
            }
          >
            {(e) => <TaskFields e={e} task={task} applications={applications} />}
          </ActionDialog>
          <ConfirmDelete label="タスク" description={`「${task.title}」を削除します。元に戻せません。`} onConfirm={() => deleteTask(task.id)} />
        </div>
      ) : null}
    </li>
  );
}

/** タスクの一覧。compact はホーム用（編集・削除・メモなし） */
export function TaskList({
  tasks,
  today,
  editable,
  applications = [],
  compact = false,
  empty = "タスクはありません",
}: {
  tasks: Task[];
  today: string;
  editable: boolean;
  applications?: ApplicationOption[];
  compact?: boolean;
  empty?: string;
}) {
  if (tasks.length === 0) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <ul className="divide-y" data-testid="task-list">
      {tasks.map((task) => (
        <TaskRow key={task.id} task={task} today={today} editable={editable} applications={applications} compact={compact} />
      ))}
    </ul>
  );
}
