import Link from "next/link";
import { Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

export function Brand({ className }: { className?: string }) {
  return (
    <Link
      href="/"
      className={cn("flex items-center gap-2.5 font-semibold text-navy", className)}
    >
      <span className="flex size-8 items-center justify-center rounded-lg bg-navy text-navy-foreground">
        <Sparkles className="size-4" aria-hidden />
      </span>
      <span className="tracking-tight">My Career AI</span>
    </Link>
  );
}
