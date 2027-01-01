"use client";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui";
import { useApi } from "@/components/use-api";

export function DeleteWorkButton({ id, title }: { id: string; title: string }) {
  const router = useRouter();
  const { call, busy } = useApi();
  return (
    <Button
      variant="danger"
      disabled={busy}
      onClick={async () => {
        if (!confirm(`Delete “${title}” with all its editions, copies, activity and wishlist entries? This can't be undone.`)) return;
        if (await call(`/api/works/${id}`, "DELETE", undefined, { refresh: false })) {
          router.push("/");
          router.refresh();
        }
      }}
    >
      <Trash2 /> Delete
    </Button>
  );
}
