"use client";

import { useRouter } from "next/navigation";
import { deleteAnalysis } from "@/app/(app)/agent/actions";
import { ConfirmDelete } from "@/components/profile/confirm-delete";

export function DeleteAnalysisButton({ id }: { id: string }) {
  const router = useRouter();
  return (
    <ConfirmDelete
      label="分析結果"
      description="このキャリア分析を削除します。この操作は元に戻せません。"
      onConfirm={async () => {
        const res = await deleteAnalysis(id);
        if (res.ok) router.replace("/agent");
        return res;
      }}
    />
  );
}
