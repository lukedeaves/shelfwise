"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Merge } from "lucide-react";
import { Modal } from "home-design";
import { Button } from "@/components/ui";
import { WorkPicker } from "@/components/forms/work-picker";
import { useApi } from "@/components/use-api";
import type { WorkRef } from "@/lib/collection";

/**
 * Merge this item into another that is really the same thing (GOTY and GOTY Enhanced,
 * say). Its editions and copies move across, each keeping its own play time.
 */
export function MergeWorkButton({ id, title, categoryId }: { id: string; title: string; categoryId: string }) {
  const router = useRouter();
  const { call, busy, error } = useApi();
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState<WorkRef | null>(null);
  const close = () => {
    setOpen(false);
    setTarget(null);
  };
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Merge /> Merge into…
      </Button>
      {open && (
        <Modal
          open
          onClose={close}
          title={`Merge “${title}” into another item`}
          footer={
            <>
              <Button variant="ghost" onClick={close}>
                Cancel
              </Button>
              <Button
                variant="primary"
                disabled={!target || target.categoryId !== categoryId || busy}
                onClick={async () => {
                  const done = await call<{ slug: string }>(`/api/works/${id}/merge`, "POST", { into: target!.id }, { refresh: false });
                  if (done) {
                    router.push(`/items/${done.slug}`);
                    router.refresh();
                  }
                }}
              >
                <Merge /> Merge
              </Button>
            </>
          }
        >
          <div className="space-y-4 text-sm">
            <p className="text-fg-2">
              For two entries that are really one thing, such as a Game of the Year edition and its Enhanced version. Everything moves across: each edition with its copies and
              play time, activity, wishlist entries, add-ons, series places and links. Details the other item is missing are filled in from this one. Then “{title}” is deleted.
            </p>
            {target ? (
              <div className="flex items-center justify-between gap-3 rounded-lg border border-line bg-surface-2 px-3 py-2">
                <span className="min-w-0 truncate font-medium">
                  Into: {target.title}
                  {target.year ? ` (${target.year})` : ""}
                </span>
                <Button size="sm" variant="ghost" onClick={() => setTarget(null)}>
                  Change
                </Button>
              </div>
            ) : (
              <WorkPicker exclude={id} placeholder="Find the item to merge into…" autoFocus onPick={setTarget} />
            )}
            {target && target.categoryId !== categoryId && <p className="text-bad">That&apos;s in a different category. Both items need to be in the same one.</p>}
            {error && <p className="text-bad">{error}</p>}
          </div>
        </Modal>
      )}
    </>
  );
}
