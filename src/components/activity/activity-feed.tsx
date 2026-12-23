import Link from "next/link";
import { FileText, ListTodo, MessageSquareText, Send, Sparkles, UserRound, type LucideIcon } from "lucide-react";
import { formatDateTime } from "@/lib/format";
import type { ActivityLog, ActivityType } from "@/types/domain";

const ACTIVITY_ICON: Record<ActivityType, LucideIcon> = {
  application: Send,
  interview: MessageSquareText,
  document: FileText,
  ai: Sparkles,
  profile: UserRound,
  task: ListTodo,
};

/** 活動履歴のタイムライン */
export function ActivityFeed({ logs, empty = "まだ活動の記録はありません" }: { logs: ActivityLog[]; empty?: string }) {
  if (logs.length === 0) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <ol className="relative space-y-5 border-l pl-6" data-testid="activity-feed">
      {logs.map((log) => {
        const Icon = ACTIVITY_ICON[log.type];
        return (
          <li key={log.id} className="relative">
            <span className="absolute top-0 -left-[37px] flex size-6 items-center justify-center rounded-full border bg-background text-primary">
              <Icon className="size-3" aria-hidden />
            </span>
            <p className="text-sm break-words">
              {log.companyName ? (
                log.href ? (
                  <Link href={log.href} className="font-medium text-primary hover:underline">
                    {log.companyName}
                  </Link>
                ) : (
                  <span className="font-medium">{log.companyName}</span>
                )
              ) : null}
              {log.companyName ? "：" : ""}
              {!log.companyName && log.href ? (
                <Link href={log.href} className="hover:underline">
                  {log.summary}
                </Link>
              ) : (
                log.summary
              )}
            </p>
            <time dateTime={log.createdAt} className="text-xs text-muted-foreground">
              {formatDateTime(log.createdAt)}
            </time>
          </li>
        );
      })}
    </ol>
  );
}
