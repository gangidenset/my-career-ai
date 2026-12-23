"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { AGENT_MODES } from "@/components/agent/agent-modes";
import { ConfirmDelete } from "@/components/profile/confirm-delete";
import { deleteConversation } from "@/app/(app)/agent/actions";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ConversationListItem } from "@/types/domain";

/** 相談履歴の一覧 */
export function ConversationList({
  conversations,
  activeId,
  editable,
}: {
  conversations: ConversationListItem[];
  activeId: string | null;
  editable: boolean;
}) {
  const router = useRouter();
  if (conversations.length === 0) {
    return <p className="text-xs text-muted-foreground">まだ相談履歴はありません。相談するとここに保存されます。</p>;
  }
  return (
    <ul className="-mx-2 space-y-0.5" data-testid="conversation-list">
      {conversations.map((c) => {
        const mode = AGENT_MODES.find((m) => m.value === c.mode);
        const active = c.id === activeId;
        return (
          <li key={c.id} className={cn("group flex items-center gap-1 rounded-lg pr-1", active ? "bg-accent" : "hover:bg-muted/60")}>
            <Link
              href={`/agent?c=${c.id}`}
              aria-current={active ? "page" : undefined}
              className="min-w-0 flex-1 px-2 py-2 outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-lg"
            >
              <p className={cn("truncate text-sm", active && "font-medium text-accent-foreground")}>{c.title ?? "無題の相談"}</p>
              <p className="truncate text-[11px] text-muted-foreground">
                {mode?.label ?? ""} ・ {formatDateTime(c.updatedAt)}
              </p>
            </Link>
            {editable ? (
              <ConfirmDelete
                label="相談"
                description={`「${c.title ?? "無題の相談"}」の会話と要約（AIの記憶）を削除します。この操作は元に戻せません。`}
                onConfirm={async () => {
                  const res = await deleteConversation(c.id);
                  if (res.ok && active) router.replace("/agent");
                  return res;
                }}
              />
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
