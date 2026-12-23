import { FlaskConical } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * サンプルデータを表示していることを明示するラベル。
 * src/lib/sample-data のデータを表示する画面には必ず表示する。
 */
export function SampleDataNotice({ className }: { className?: string }) {
  return (
    <p
      data-testid="sample-data-notice"
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border border-dashed border-warning/60 bg-warning/10 px-3 py-1 text-xs text-foreground",
        className,
      )}
    >
      <FlaskConical className="size-3.5 text-warning" aria-hidden />
      サンプルデータを表示中（実データではありません）
    </p>
  );
}
