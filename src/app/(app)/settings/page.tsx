import type { Metadata } from "next";
import { Download } from "lucide-react";
import { PageHeader } from "@/components/common/page-header";
import { DeleteAllDataButton } from "@/components/settings/delete-all-data";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { isAiConfigured } from "@/lib/ai/config";
import { requireSession } from "@/lib/auth";

export const metadata: Metadata = { title: "データ管理" };

export default async function SettingsPage() {
  const session = await requireSession();
  const demo = session.mode === "demo";
  const aiApi = isAiConfigured();

  return (
    <div className="space-y-6">
      <PageHeader title="データ管理" description="データのエクスポート・削除と、バックアップ・利用料金について" />

      {demo ? (
        <p className="rounded-lg border bg-muted px-4 py-3 text-sm text-muted-foreground">
          デモモードではエクスポート・削除は利用できません（Supabaseを設定してください）。
        </p>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>データのエクスポート</CardTitle>
          <CardDescription>
            保存しているデータ（プロフィール・職歴・求人・選考状況・AI相談・面接対策・作成した書類・タスク・活動履歴）を1つのJSONファイルでダウンロードします。
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {demo ? (
            <Button disabled>
              <Download aria-hidden />
              エクスポート（JSON）
            </Button>
          ) : (
            <Button asChild>
              {/* ファイルのダウンロードのため、画面遷移ではなく通常のリンクにする */}
              <a href="/settings/export" download>
                <Download aria-hidden />
                エクスポート（JSON）
              </a>
            </Button>
          )}
          <p className="text-xs text-muted-foreground">
            アップロードした書類ファイル本体は含まれません。必要なファイルは「プロフィール・書類」の書類タブから個別にダウンロードしてください。ファイルには個人情報が含まれるため、保管場所に注意してください。
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>バックアップについて</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm leading-relaxed text-muted-foreground">
          <p>
            Supabase の無料プランには自動バックアップがありません。大事な節目（書類を確定したとき、選考が進んだときなど）や、月に1回程度を目安に、上の「エクスポート」で手元に保存してください。
          </p>
          <p>書類ファイル本体は、アップロード元のファイルを手元に残しておくのが確実です。</p>
          <p>
            無料プランのプロジェクトは、1週間ほど使わないと一時停止されます。停止してもデータは消えず、Supabase の管理画面から再開できます。
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>利用料金について</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm leading-relaxed text-muted-foreground">
          {aiApi ? (
            <p>
              Claude API（ANTHROPIC_API_KEY）が設定されています。AI相談・書類解析などをアプリから直接実行すると、使った分だけ Anthropic の利用料金がかかります。利用額は Claude Console の Usage で確認し、必要に応じて上限額を設定してください。
            </p>
          ) : (
            <p>
              現在はAIのAPIを使わず、作成したプロンプトをお使いのAIに貼り付ける方式のため、AIのAPI利用料金はかかりません（お使いのAIサービスの料金プランのみ）。
            </p>
          )}
          <p>
            Supabase・Vercel はどちらも無料プランの範囲で利用できます。目安として、Supabase はデータベース500MB・ファイル1GBまで、Vercel は個人利用の範囲であれば十分です。使用量はそれぞれの管理画面（Supabase：Usage、Vercel：Usage）で確認できます。
          </p>
        </CardContent>
      </Card>

      <Card className="border-destructive/40">
        <CardHeader>
          <CardTitle className="text-destructive">データの一括削除</CardTitle>
          <CardDescription>
            このアプリに保存したデータとアップロードしたファイルをすべて削除します。ログイン用のアカウントは残ります。個別のデータは、それぞれの画面から削除できます。
          </CardDescription>
        </CardHeader>
        <CardContent>
          <DeleteAllDataButton disabled={demo} />
        </CardContent>
      </Card>
    </div>
  );
}
