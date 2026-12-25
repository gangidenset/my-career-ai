"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteAllData } from "@/app/(app)/settings/actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DELETE_CONFIRM_TEXT } from "@/lib/constants/data-management";

/** すべてのデータを削除する（確認の文字を入力してから実行） */
export function DeleteAllDataButton({ disabled }: { disabled?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function onOpenChange(next: boolean) {
    if (pending) return;
    setOpen(next);
    if (!next) {
      setText("");
      setError(null);
    }
  }

  function onDelete() {
    setError(null);
    startTransition(async () => {
      const res = await deleteAllData(text);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setOpen(false);
      setText("");
      setDone(res.message);
      router.refresh();
    });
  }

  return (
    <div className="space-y-2">
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogTrigger asChild>
          <Button variant="destructive" disabled={disabled}>
            すべてのデータを削除
          </Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>すべてのデータを削除しますか？</DialogTitle>
            <DialogDescription>
              プロフィール・書類ファイル・求人・選考状況・AI相談・タスク・活動履歴など、このアプリに保存したデータがすべて削除されます。元に戻すことはできません。先にエクスポートしておくことをおすすめします。
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="delete-confirm">確認のため「{DELETE_CONFIRM_TEXT}」と入力してください</Label>
            <Input
              id="delete-confirm"
              value={text}
              autoComplete="off"
              onChange={(e) => setText(e.target.value)}
              disabled={pending}
            />
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
              キャンセル
            </Button>
            <Button
              variant="destructive"
              onClick={onDelete}
              disabled={pending || text.trim() !== DELETE_CONFIRM_TEXT}
            >
              {pending ? "削除しています…" : "削除する"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {done ? (
        <p role="status" className="text-sm text-muted-foreground">
          {done}
        </p>
      ) : null}
    </div>
  );
}
