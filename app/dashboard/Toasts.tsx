"use client";

import { useState } from "react";

export type ToastType = "success" | "error" | "info";

interface Toast {
  id: string;
  message: string;
  type: ToastType;
}

export type ShowToast = (message: string, type?: ToastType) => void;

const TOAST_STYLES: Record<ToastType, string> = {
  success: "bg-good text-white",
  error: "bg-critical text-white",
  info: "bg-ink text-white",
};

export function useToasts(): { toasts: Toast[]; showToast: ShowToast } {
  const [toasts, setToasts] = useState<Toast[]>([]);

  function showToast(message: string, type: ToastType = "info") {
    const id = crypto.randomUUID();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }

  return { toasts, showToast };
}

export default function Toasts({ toasts }: { toasts: Toast[] }) {
  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 items-end">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`${TOAST_STYLES[t.type]} text-[13px] font-medium rounded-lg px-4 py-2.5 shadow-lg max-w-sm`}
        >
          {t.message}
        </div>
      ))}
    </div>
  );
}
