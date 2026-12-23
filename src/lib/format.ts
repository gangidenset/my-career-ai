const TIME_ZONE = "Asia/Tokyo";

export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat("ja-JP", {
    timeZone: TIME_ZONE,
    month: "numeric",
    day: "numeric",
    weekday: "short",
  }).format(new Date(iso));
}

export function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat("ja-JP", {
    timeZone: TIME_ZONE,
    month: "numeric",
    day: "numeric",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function formatFullDate(date: Date): string {
  return new Intl.DateTimeFormat("ja-JP", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "short",
  }).format(date);
}

/** 年収レンジ（万円）を表示用に整形 */
export function formatSalaryRange(
  min: number | null,
  max: number | null,
): string {
  if (min === null && max === null) return "未設定";
  if (min !== null && max !== null) return `${min}〜${max}万円`;
  if (min !== null) return `${min}万円〜`;
  return `〜${max}万円`;
}

/** YYYY-MM を「2020年4月」形式に */
export function formatYearMonth(value: string | null): string {
  if (!value) return "現在";
  const [year, month] = value.split("-");
  return `${year}年${Number(month)}月`;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
