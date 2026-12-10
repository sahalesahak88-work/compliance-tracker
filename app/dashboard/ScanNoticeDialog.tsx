"use client";

// Shown before every "Upload to auto-fill": says where the file goes
// and warns against uploading identity documents or patient data.
// When scanning is off, it explains how to turn it on instead.
export default function ScanNoticeDialog({
  scanning,
  onCancel,
  onContinue,
}: {
  scanning: { available: boolean; providerLabel: string | null; reason: string | null };
  onCancel: () => void;
  onContinue: () => void;
}) {
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="scan-notice-title" className="fixed inset-0 bg-ink/40 flex items-center justify-center z-50 px-4">
      <div className="bg-surface rounded-2xl shadow-xl max-w-md w-full p-6">
        <h3 id="scan-notice-title" className="text-[15px] font-semibold text-ink mb-2">
          {scanning.available ? "Before you upload" : "Document scanning is off"}
        </h3>
        {scanning.available ? (
          <div className="text-[14px] text-ink-faint space-y-2 mb-6">
            <p>
              The file will be sent to {scanning.providerLabel ?? "an external AI service"} to read the license
              details. It is processed outside the UAE.
            </p>
            <p className="text-ink">
              Upload only the license or certificate. Do not upload Emirates ID, passport copies or anything with
              patient information. Cover those details first if they are on the same page.
            </p>
            <p>
              <a href="/privacy" target="_blank" rel="noopener" className="text-brand hover:underline">
                Privacy notice
              </a>
            </p>
          </div>
        ) : (
          <p className="text-[14px] text-ink-faint mb-6">
            {scanning.reason ?? "An owner or admin can turn it on in Settings."} You can still add the item by hand.
          </p>
        )}
        <div className="flex items-center justify-end gap-2">
          <button onClick={onCancel} className="text-[13px] text-ink-soft hover:text-ink px-4 py-2">
            {scanning.available ? "Cancel" : "Close"}
          </button>
          {scanning.available && (
            <button
              onClick={onContinue}
              className="bg-ink text-white text-[13px] font-medium rounded-lg px-4 py-2 hover:bg-brand-dark transition"
            >
              I understand, choose file
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
