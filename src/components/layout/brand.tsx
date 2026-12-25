import Link from "next/link";
import Image from "next/image";
import { cn } from "@/lib/utils";

export function Brand({ className }: { className?: string }) {
  return (
    <Link
      href="/"
      className={cn("flex items-center gap-2.5 font-semibold text-navy", className)}
    >
      <Image src="/icons/logo-64.png" alt="" width={32} height={32} className="size-8 shrink-0" priority />
      <span className="tracking-tight">My Career AI</span>
    </Link>
  );
}
