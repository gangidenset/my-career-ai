import { cn } from "@/lib/utils";

/** 経歴との適合度（0-100）。Phase 4でAIが算出する。 */
export function MatchScore({ score, className }: { score: number | null; className?: string }) {
  if (score === null) {
    return <span className={cn("text-xs text-muted-foreground", className)}>適合度 未分析</span>;
  }
  return (
    <span className={cn("flex items-center gap-2 text-xs text-muted-foreground", className)}>
      適合度
      <span className="h-1.5 w-16 overflow-hidden rounded-full bg-muted" aria-hidden>
        <span className="block h-full rounded-full bg-primary" style={{ width: `${score}%` }} />
      </span>
      <span className="font-semibold text-foreground">{score}%</span>
    </span>
  );
}
