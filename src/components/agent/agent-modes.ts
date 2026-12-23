import {
  BriefcaseBusiness,
  Building,
  FilePen,
  MessagesSquare,
  Mic,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";

/** AI転職エージェントの機能（仕様書 3-3）。DBの ai_conversations.mode と一致させる。 */
export const AGENT_MODES = [
  {
    value: "career",
    label: "キャリア分析",
    description: "職歴・スキルの棚卸し、強み・市場価値の分析",
    icon: TrendingUp,
    examples: ["私の経歴から強みと弱みを分析して", "年収アップのためのキャリアロードマップを作って"],
  },
  {
    value: "job",
    label: "求人分析",
    description: "求人票の解析、経歴との適合度、応募優先度",
    icon: BriefcaseBusiness,
    examples: ["登録中の求人を応募優先度順に並べて", "この求人の必須スキルと私の経歴を比較して"],
  },
  {
    value: "company",
    label: "企業研究",
    description: "事業内容・企業文化・求人との整合性",
    icon: Building,
    examples: ["選考中の企業の事業内容をまとめて", "面接前に知っておくべき企業情報を教えて"],
  },
  {
    value: "document",
    label: "書類作成",
    description: "履歴書・職務経歴書・自己PR・志望動機",
    icon: FilePen,
    examples: ["応募先に合わせて志望動機の下書きを作って", "職務経歴書の改善点を教えて"],
  },
  {
    value: "interview",
    label: "面接対策",
    description: "想定質問・回答例・模擬面接・振り返り",
    icon: Mic,
    examples: ["二次面接の想定質問を10個作って", "模擬面接をしてほしい"],
  },
  {
    value: "consult",
    label: "転職相談",
    description: "転職理由の整理、企業比較、次の行動",
    icon: MessagesSquare,
    examples: ["内定先と選考中の企業を比較して", "今週やるべきことを優先順位付きで教えて"],
  },
] as const satisfies readonly {
  value: string;
  label: string;
  description: string;
  icon: LucideIcon;
  examples: readonly string[];
}[];

export type AgentMode = (typeof AGENT_MODES)[number]["value"];
