import Link from "next/link";
import { ChevronRight, FileText, PenLine } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { DraftSummary } from "@/lib/data/writing";
import { formatDateTime } from "@/lib/format";
import { docTypeLabel } from "@/lib/validation/writing";

/** 作成した書類の一覧 */
export function DraftList({ drafts, showCompany = true, empty }: { drafts: DraftSummary[]; showCompany?: boolean; empty: string }) {
  if (drafts.length === 0) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <ul className="divide-y" data-testid="draft-list">
      {drafts.map((d) => (
        <li key={d.groupId}>
          <Link href={`/profile/writing/${d.groupId}`} className="flex items-center gap-3 py-3 hover:bg-muted/40 sm:px-2">
            <FileText className="size-4 shrink-0 text-primary" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{d.title || docTypeLabel(d.docType)}</p>
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                <Badge variant="secondary">{docTypeLabel(d.docType)}</Badge>
                {showCompany && d.companyName ? <span>{d.companyName}</span> : null}
                <span>第{d.latestVersion}版</span>
                <span>{formatDateTime(d.updatedAt)}</span>
              </p>
            </div>
            {d.finalVersion ? <Badge>第{d.finalVersion}版で確定</Badge> : <Badge variant="outline">下書き</Badge>}
            <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function NewDraftButton({ enabled, query = "" }: { enabled: boolean; query?: string }) {
  if (!enabled) {
    return (
      <Button size="sm" disabled title="デモモードでは作成できません">
        <PenLine /> 書類を作成
      </Button>
    );
  }
  return (
    <Button asChild size="sm">
      <Link href={`/profile/writing/new${query}`}>
        <PenLine /> 書類を作成
      </Link>
    </Button>
  );
}
