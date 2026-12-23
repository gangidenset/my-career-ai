import {
  Building2,
  House,
  Sparkles,
  UserRound,
  type LucideIcon,
} from "lucide-react";

export type NavItem = {
  href: string;
  label: string;
  shortLabel: string;
  description: string;
  icon: LucideIcon;
  /** AI転職エージェント（中心機能）を強調表示する */
  primary?: boolean;
};

/** 基本画面4つ（仕様書 3章） */
export const NAV_ITEMS: NavItem[] = [
  {
    href: "/",
    label: "ホーム",
    shortLabel: "ホーム",
    description: "状況・タスク・予定",
    icon: House,
  },
  {
    href: "/agent",
    label: "AI転職エージェント",
    shortLabel: "AI相談",
    description: "分析・書類・面接対策",
    icon: Sparkles,
    primary: true,
  },
  {
    href: "/jobs",
    label: "求人・企業管理",
    shortLabel: "求人・企業",
    description: "求人と選考状況",
    icon: Building2,
  },
  {
    href: "/profile",
    label: "プロフィール・書類",
    shortLabel: "プロフィール",
    description: "経歴・希望条件・書類",
    icon: UserRound,
  },
];

export function isNavActive(pathname: string, href: string): boolean {
  // 活動管理（タスク・スケジュール・活動レポート）はホームの一部として扱う
  if (href === "/") return pathname === "/" || pathname === "/activity" || pathname.startsWith("/activity/");
  return pathname === href || pathname.startsWith(`${href}/`);
}
