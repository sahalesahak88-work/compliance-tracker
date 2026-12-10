"use client";

import type { License } from "@/lib/models";

interface Props {
  license: License | undefined;
  deleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export default function DeleteConfirmDialog({ license, deleting, onCancel, onConfirm }: Props) {
  return (
    <div className="fixed inset-0 bg-ink/40 flex items-center justify-center z-50 px-4">
      <div className="bg-surface rounded-2xl shadow-xl max-w-sm w-full p-6">
        <h3 className="text-[15px] font-semibold text-ink mb-2">Delete this item?</h3>
        <p className="text-[14px] text-ink-faint mb-6">
          {license
            ? `"${license.name}" will be permanently removed. This can't be undone.`
            : "This can't be undone."}
        </p>
        <div className="flex items-center justify-end gap-2">
          <button
            onClick={onCancel}
            className="text-[13px] text-ink-soft hover:text-ink px-4 py-2"
            disabled={deleting}
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={deleting}
            className="bg-critical text-white text-[13px] font-medium rounded-lg px-4 py-2 hover:opacity-90 transition disabled:opacity-50"
          >
            {deleting ? "Deleting…" : "Delete"}
          </button>
        </div>
      </div>
    </div>
  );
}
