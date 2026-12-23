import Link from "next/link";
import type { Metadata } from "next";
import { Brand } from "@/components/layout/brand";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { isSupabaseConfigured } from "@/lib/env";
import { sanitizeNextPath } from "@/lib/redirect";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "ログイン" };

const ERROR_MESSAGES: Record<string, string> = {
  not_allowed: "このアカウントではログインできません",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next, error } = await searchParams;
  const nextPath = sanitizeNextPath(typeof next === "string" ? next : undefined);
  const initialError = typeof error === "string" ? (ERROR_MESSAGES[error] ?? null) : null;
  const configured = isSupabaseConfigured();

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <Brand className="mb-8 text-lg" />
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>ログイン</CardTitle>
          <CardDescription>本人専用のアプリです。登録済みのアカウントでログインしてください。</CardDescription>
        </CardHeader>
        <CardContent>
          {configured ? (
            <LoginForm next={nextPath} initialError={initialError} />
          ) : (
            <div className="space-y-4 text-sm">
              <p className="rounded-md bg-muted px-3 py-2 text-muted-foreground">
                Supabaseが未設定のため、デモモード（サンプルデータのみ）で動作しています。ログインは不要です。
              </p>
              <Button asChild className="w-full">
                <Link href="/">ホームへ</Link>
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
