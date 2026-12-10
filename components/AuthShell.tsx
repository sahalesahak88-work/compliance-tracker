import type { ReactNode } from "react";

// Split layout for sign-in, sign-up and password pages. The left panel
// holds one large capsule that empties slowly (time left running out);
// the form sits on plain paper at the right. On small screens the panel
// collapses to a thin bar above the form.
export default function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-paper">
      <aside className="bg-ink text-white lg:w-[46%] lg:min-h-screen flex flex-col">
        {/* Mobile: product name and a thin capsule bar */}
        <div className="lg:hidden px-6 pt-5 pb-4">
          <p className="text-[15px] font-semibold">Compliance Tracker</p>
          <div className="relative h-1.5 mt-3 rounded-full bg-white/15" aria-hidden="true">
            <span className="capsule-empty absolute inset-y-0 start-0 w-full rounded-full bg-dock" />
          </div>
        </div>

        {/* Desktop: the large capsule */}
        <div className="hidden lg:flex flex-1 flex-col justify-between px-14 py-12">
          <p className="text-[15px] font-semibold">Compliance Tracker</p>

          <div>
            <p className="text-[40px] leading-[1.1] font-medium tracking-[-0.02em] max-w-[14ch]">
              Know what lapses next.
            </p>
            <p className="text-[15px] text-[#b4c8c3] mt-4 max-w-[38ch] leading-relaxed">
              Every DHA, DOH and MOHAP license on one runway, with reminders
              at 90, 60, 30 and 7 days.
            </p>

            <div className="mt-12" aria-hidden="true">
              <div className="relative h-14 rounded-full bg-white/10">
                <span className="capsule-empty absolute inset-y-0 start-0 w-full rounded-full bg-dock" />
              </div>
              <div className="flex justify-between text-[12px] text-[#b4c8c3] mt-3">
                <span>Today</span>
                <span>12 months</span>
              </div>
            </div>
          </div>

          <p className="text-[13px] text-[#b4c8c3]">
            For UAE clinics, labs and distributors. ·{" "}
            <a href="/privacy" className="underline hover:text-white">
              Privacy
            </a>
          </p>
        </div>
      </aside>

      <main className="flex-1 flex items-start lg:items-center justify-center px-6 py-12 lg:py-16">
        <div className="w-full max-w-sm">
          <h1 className="text-[24px] font-semibold text-ink tracking-[-0.015em] leading-tight">
            {title}
          </h1>
          {subtitle && <p className="text-[15px] text-ink-faint mt-2 mb-8">{subtitle}</p>}
          {!subtitle && <div className="mb-8" />}
          {children}
          {footer && (
            <p className="text-[14px] text-ink-faint mt-8 pt-6 border-t border-line">{footer}</p>
          )}
        </div>
      </main>
    </div>
  );
}

// Shared form styles for the auth pages: inputs 6px radius, buttons square.
export const authInput =
  "w-full bg-surface border border-line-strong rounded-md px-3 py-2.5 text-[15px] text-ink focus:outline-none focus:border-ink focus:ring-1 focus:ring-ink transition";
export const authLabel = "block text-[13px] font-medium text-ink-soft mb-1.5";
export const authButton =
  "w-full bg-ink text-white rounded-md py-2.5 text-[15px] font-medium hover:bg-brand-dark transition disabled:opacity-50";
export const authError = "text-[13px] text-critical border-s-2 border-critical ps-3 py-1";
export const authLink = "text-ink font-medium underline underline-offset-4 decoration-line-strong hover:decoration-ink";
