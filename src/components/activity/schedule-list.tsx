import Link from "next/link";
import { CalendarClock, CircleCheck, Hourglass, ListTodo, type LucideIcon } from "lucide-react";
import { relativeDayLabel, startOfTokyoDay } from "@/lib/activity/dates";
import { groupByDay, type ScheduleItem, type ScheduleKind } from "@/lib/activity/schedule";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

const KIND: Record<ScheduleKind, { label: string; icon: LucideIcon }> = {
  interview: { label: "面接", icon: CalendarClock },
  deadline: { label: "期限", icon: Hourglass },
  task: { label: "タスク", icon: ListTodo },
};

const TIME = new Intl.DateTimeFormat("ja-JP", { timeZone: "Asia/Tokyo", hour: "2-digit", minute: "2-digit" });

/** 日付ごとの予定（面接・回答期限・タスクの期限） */
export function ScheduleList({ items, today, empty = "予定はありません" }: { items: ScheduleItem[]; today: string; empty?: string }) {
  if (items.length === 0) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <ol className="space-y-4" data-testid="schedule-list">
      {groupByDay(items).map((group) => (
        <li key={group.day}>
          <p className={cn("mb-2 text-xs font-semibold", group.day === today ? "text-primary" : group.day < today ? "text-muted-foreground" : "text-foreground")}>
            {formatDate(startOfTokyoDay(group.day).toISOString())}
            <span className="ml-1.5 font-normal text-muted-foreground">{relativeDayLabel(group.day, today).replace("超過", "前")}</span>
          </p>
          <ul className="space-y-2">
            {group.items.map((item) => {
              const { label, icon: Icon } = KIND[item.kind];
              const body = (
                <>
                  <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-md", item.overdue ? "bg-destructive/10 text-destructive" : "bg-accent text-primary")}>
                    {item.kind === "task" && item.done ? <CircleCheck className="size-3.5" aria-hidden /> : <Icon className="size-3.5" aria-hidden />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={cn("block text-sm break-words", item.done && "text-muted-foreground line-through")}>
                      <span className="sr-only">{label}：</span>
                      {item.title}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {item.at ? TIME.format(new Date(item.at)) : label}
                      {item.companyName ? ` ・ ${item.companyName}` : ""}
                      {item.overdue ? <span className="ml-1 font-medium text-destructive">期限切れ</span> : null}
                    </span>
                  </span>
                </>
              );
              return (
                <li key={item.key}>
                  {item.href ? (
                    <Link href={item.href} className="-mx-2 flex items-start gap-3 rounded-md px-2 py-1 hover:bg-accent/60">
                      {body}
                    </Link>
                  ) : (
                    <div className="flex items-start gap-3 py-1">{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </li>
      ))}
    </ol>
  );
}
