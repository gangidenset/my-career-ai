import { ActivityNav } from "@/components/activity/activity-nav";

/** 活動管理（タスク・スケジュール・活動レポート）。ナビゲーションでは「ホーム」に含める */
export default function ActivityLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-6">
      <div className="overflow-x-auto">
        <ActivityNav />
      </div>
      {children}
    </div>
  );
}
