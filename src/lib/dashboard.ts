import {
  getStatusMeta,
  hasApplied,
  STATUS_STAGES,
  type StatusStage,
} from "@/lib/constants/application-status";
import type { Application } from "@/types/domain";

export type DashboardStats = {
  registered: number;
  applied: number;
  inProgress: number;
  upcomingInterviews: number;
  offered: number;
};

/** ホーム画面の集計（データの出どころに依存しない純粋関数） */
export function computeDashboardStats(
  applications: Application[],
  now: Date = new Date(),
): DashboardStats {
  return {
    registered: applications.length,
    applied: applications.filter((a) => hasApplied(a.status)).length,
    inProgress: applications.filter(
      (a) => getStatusMeta(a.status).stage === "in_progress",
    ).length,
    upcomingInterviews: applications.filter(
      (a) =>
        a.nextEvent !== null &&
        a.nextEvent.label.includes("面接") &&
        new Date(a.nextEvent.date).getTime() >= now.getTime(),
    ).length,
    offered: applications.filter((a) => a.status === "offered").length,
  };
}

/** 選考段階ごとの件数（進捗バー用） */
export function countByStage(
  applications: Application[],
): { stage: StatusStage; label: string; count: number }[] {
  return STATUS_STAGES.map(({ value, label }) => ({
    stage: value,
    label,
    count: applications.filter((a) => getStatusMeta(a.status).stage === value)
      .length,
  }));
}
