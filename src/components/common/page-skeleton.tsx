/**
 * 画面切り替え中の表示（loading.tsx で使う）。
 * 各画面は表示のたびにサーバーでデータを取得するため、届くまでの間にこの骨組みを即座に表示する。
 * 存在しないIDで 404 を返す詳細画面には使わない（読み込み中の表示を送り始めると 404 を返せなくなるため）。
 */
export function PageSkeleton() {
  return (
    <div role="status" aria-live="polite" className="space-y-6">
      <span className="sr-only">読み込み中…</span>
      <div className="space-y-2" aria-hidden>
        <div className="h-7 w-40 animate-pulse rounded-md bg-muted" />
        <div className="h-4 w-64 max-w-full animate-pulse rounded-md bg-muted" />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5" aria-hidden>
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="h-20 animate-pulse rounded-xl border bg-card" />
        ))}
      </div>
      <div className="h-40 animate-pulse rounded-xl border bg-card" aria-hidden />
      <div className="grid gap-6 lg:grid-cols-2" aria-hidden>
        <div className="h-56 animate-pulse rounded-xl border bg-card" />
        <div className="h-56 animate-pulse rounded-xl border bg-card" />
      </div>
    </div>
  );
}
