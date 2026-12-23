import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

/** 後続Phaseで有効になる操作ボタン（現在は無効） */
export function ComingSoonButton({
  phase,
  children,
  variant = "outline",
}: {
  phase: number;
  children: ReactNode;
  variant?: "default" | "outline";
}) {
  return (
    <Button
      variant={variant}
      disabled
      title={`Phase ${phase}で実装予定`}
      className="disabled:opacity-70"
    >
      {children}
      <Badge variant="secondary" className="ml-1 px-1.5 text-[10px]">
        Phase {phase}
      </Badge>
    </Button>
  );
}
