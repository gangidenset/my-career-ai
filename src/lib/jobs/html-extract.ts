/**
 * 求人ページの HTML から、本文テキストと構造化データ（schema.org の JobPosting）を取り出す。
 * 多くの求人サイトは検索エンジン向けに JobPosting を埋め込んでいるため、あればAIなしで項目を埋められる。
 */

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", yen: "¥", copy: "©" };

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, code: string) => {
    if (code[0] === "#") {
      const n = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[code.toLowerCase()] ?? m;
  });
}

/** HTML を読みやすいテキストに（スクリプト・ナビゲーション等を除く） */
export function htmlToText(html: string, maxLength = 30000): string {
  const text = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|template|iframe|head|nav|footer)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6]|tr|section|article|dt|dd|table|ul|ol)>/gi, "\n")
    .replace(/<(li)\b[^>]*>/gi, "・")
    .replace(/<[^>]+>/g, " ");
  return decodeEntities(text)
    .replace(/[ \t\u3000]+/g, " ")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .join("\n")
    .slice(0, maxLength);
}

export function extractTitle(html: string): string | null {
  const m = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = m ? decodeEntities(m[1]).replace(/\s+/g, " ").trim() : "";
  return title || null;
}

export type ParsedPosting = {
  companyName: string | null;
  companyWebsite: string | null;
  title: string | null;
  location: string | null;
  employmentType: string | null;
  remotePolicy: string | null;
  salaryMin: number | null; // 万円（年収）
  salaryMax: number | null;
  requiredSkills: string[];
  preferredSkills: string[];
  description: string | null;
};

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? decodeEntities(v).trim() : null);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]);

function findJobPosting(node: unknown): Obj | null {
  for (const item of arr(node)) {
    if (!isObj(item)) continue;
    const type = arr(item["@type"]).map(String);
    if (type.includes("JobPosting")) return item;
    const nested = findJobPosting(item["@graph"]);
    if (nested) return nested;
  }
  return null;
}

const EMPLOYMENT: Record<string, string> = {
  FULL_TIME: "正社員",
  PART_TIME: "パート・アルバイト",
  CONTRACTOR: "業務委託",
  TEMPORARY: "契約社員",
  INTERN: "インターン",
  VOLUNTEER: "ボランティア",
  PER_DIEM: "日払い",
  OTHER: "その他",
};

/** 円 → 万円（年収）。月給・時給は年額に換算 */
function toAnnualManYen(value: unknown, unit: string | null): number | null {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value.replace(/[,，]/g, "")) : NaN;
  if (!Number.isFinite(n) || n <= 0) return null;
  const factor = { HOUR: 8 * 20 * 12, DAY: 20 * 12, WEEK: 52, MONTH: 12, YEAR: 1 }[unit ?? "YEAR"] ?? 1;
  const yen = n * factor;
  // 「万円」単位で書かれている場合（極端に小さい値）はそのまま
  return yen < 10000 ? Math.round(n) : Math.round(yen / 10000);
}

function formatLocation(value: unknown): string | null {
  const parts = arr(value)
    .map((loc) => {
      const address = isObj(loc) ? loc.address : null;
      if (typeof address === "string") return address;
      if (!isObj(address)) return null;
      return [address.addressRegion, address.addressLocality, address.streetAddress].map(str).filter(Boolean).join("");
    })
    .filter((v): v is string => Boolean(v));
  return parts.length ? [...new Set(parts)].join("、").slice(0, 200) : null;
}

/** JSON-LD の JobPosting を取り出す（なければ null） */
export function extractJobPostingJsonLd(html: string): ParsedPosting | null {
  const scripts = html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
  for (const [, body] of scripts) {
    let data: unknown;
    try {
      data = JSON.parse(body.trim());
    } catch {
      continue;
    }
    const job = findJobPosting(data);
    if (!job) continue;

    const org = isObj(job.hiringOrganization) ? job.hiringOrganization : null;
    const salary = isObj(job.baseSalary) ? job.baseSalary : null;
    const salaryValue = salary && isObj(salary.value) ? salary.value : null;
    const unit = str(salaryValue?.unitText ?? salary?.unitText)?.toUpperCase() ?? null;
    const minRaw = salaryValue?.minValue ?? salaryValue?.value ?? (salary && !isObj(salary.value) ? salary.value : null);
    const maxRaw = salaryValue?.maxValue ?? null;
    let salaryMin = toAnnualManYen(minRaw, unit);
    let salaryMax = toAnnualManYen(maxRaw, unit);
    if (salaryMin !== null && salaryMax !== null && salaryMin > salaryMax) [salaryMin, salaryMax] = [salaryMax, salaryMin];

    const employment = arr(job.employmentType).map((v) => EMPLOYMENT[String(v).toUpperCase()] ?? str(v)).filter(Boolean);
    const remote = str(job.jobLocationType)?.toUpperCase() === "TELECOMMUTE" ? "リモート可" : null;
    const skills = arr(job.skills)
      .flatMap((v) => (typeof v === "string" ? v.split(/[,、\n]/) : isObj(v) ? [str(v.name) ?? ""] : []))
      .map((s) => s.trim())
      .filter((s) => s && s.length <= 100)
      .slice(0, 30);
    const description = str(job.description);

    return {
      companyName: str(org?.name),
      companyWebsite: str(org?.sameAs) ?? str(org?.url),
      title: str(job.title),
      location: formatLocation(job.jobLocation),
      employmentType: employment.length ? employment.join("・") : null,
      remotePolicy: remote,
      salaryMin,
      salaryMax,
      requiredSkills: skills,
      preferredSkills: [],
      description: description ? htmlToText(description, 20000) : null,
    };
  }
  return null;
}
