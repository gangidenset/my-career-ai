import type { Metadata } from "next";
import { AddTaskDialog, TaskList } from "@/components/activity/task-list";
import { PageHeader } from "@/components/common/page-header";
import { SampleDataNotice } from "@/components/common/sample-data-notice";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { isOverdue } from "@/lib/activity/tasks";
import { applicationOptions, loadActivityOverview } from "@/lib/data/activity-overview";

export const metadata: Metadata = { title: "タスク" };

export default async function TasksPage() {
  const { overview, editable } = await loadActivityOverview();
  const { tasks, today } = overview;
  const options = applicationOptions(overview.applications);
  const open = tasks.filter((t) => !t.done);
  const done = tasks.filter((t) => t.done);
  const overdue = open.filter((t) => isOverdue(t, today)).length;

  return (
    <>
      <PageHeader
        title="タスク"
        description="転職活動でやることを期限・優先度つきで管理します。AIの提案からも追加できます。"
        actions={editable ? <AddTaskDialog applications={options} enabled /> : <SampleDataNotice />}
      />
      <Card>
        <CardHeader>
          <CardTitle>未完了のタスク（{open.length}件）</CardTitle>
          {overdue > 0 ? <CardDescription className="text-destructive">期限切れが{overdue}件あります</CardDescription> : null}
          {!editable ? (
            <CardAction>
              <AddTaskDialog applications={options} enabled={false} />
            </CardAction>
          ) : null}
        </CardHeader>
        <CardContent>
          <TaskList tasks={open} today={today} editable={editable} applications={options} empty="未完了のタスクはありません" />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>完了したタスク（{done.length}件）</CardTitle>
        </CardHeader>
        <CardContent>
          {done.length > 0 ? (
            <details>
              <summary className="cursor-pointer text-sm text-primary">表示する</summary>
              <div className="mt-3">
                <TaskList tasks={done} today={today} editable={editable} applications={options} />
              </div>
            </details>
          ) : (
            <p className="text-sm text-muted-foreground">完了したタスクはまだありません</p>
          )}
        </CardContent>
      </Card>
    </>
  );
}
