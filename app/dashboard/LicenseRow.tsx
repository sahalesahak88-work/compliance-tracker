"use client";

import Link from "next/link";
import type { License } from "@/lib/models";
import { getExpiryStatus, type Risk } from "@/lib/expiry";
import { describeLateStatus, getLateStatus, localToday } from "@/lib/penalties";
import { CATEGORY_TYPE_DOT, getTypeDef, buildDetailLine } from "@/lib/categoryTypes";
import RowActionsMenu from "./RowActionsMenu";
import { formatDate } from "@/lib/dates";

const RISK_STYLES: Record<Risk, { bar: string; badgeBg: string; badgeText: string }> = {
  critical: { bar: "bg-critical", badgeBg: "bg-critical-soft", badgeText: "text-critical" },
  warning: { bar: "bg-warning", badgeBg: "bg-warning-soft", badgeText: "text-warning" },
  good: { bar: "bg-good", badgeBg: "bg-good-soft", badgeText: "text-good" },
};

interface Props {
  license: License;
  categoryName: string | undefined;
  latestFee?: string | null;
  onRenew: () => void;
  onChecklist: () => void;
  onView: () => void;
  onEdit: () => void;
  onDelete?: () => void;
}

export default function LicenseRow({
  license,
  categoryName,
  latestFee = null,
  onRenew,
  onChecklist,
  onView,
  onEdit,
  onDelete,
}: Props) {
  const status = getExpiryStatus(license.expiryDate);
  const risk = RISK_STYLES[status.risk];
  const late = getLateStatus(license, localToday(), latestFee);
  const itemTypeKey = license.typeKey || "license_permit";
  const itemTypeDef = getTypeDef(itemTypeKey);
  const detailLine = buildDetailLine(itemTypeKey, license as unknown as Record<string, unknown>);

  return (
    <div className="flex items-stretch group hover:bg-paper/60 transition-colors">
      <div className={`w-[3px] shrink-0 ${risk.bar}`} />
      <div className="flex-1 px-5 py-4 sm:py-4.5 flex items-center justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <p className="text-[15px] font-medium text-ink leading-tight">
              <Link href={`/licenses/${license.id}`} className="hover:text-brand hover:underline">
                {license.name}
              </Link>
            </p>
            <span
              className={`text-[11.5px] font-semibold px-2 py-[3px] rounded-full tabular-nums ${risk.badgeBg} ${risk.badgeText} shrink-0`}
            >
              {status.label}
            </span>
          </div>
          <p className="text-[12.5px] text-ink-faint mt-1 leading-snug">
            {detailLine ? `${detailLine} · ` : ""}
            {itemTypeDef.dueDateLabel} {formatDate(license.expiryDate)}
            {license.notes ? ` · ${license.notes}` : ""}
          </p>
          {late?.rule && (
            <p className="text-[12.5px] text-critical font-medium mt-1 leading-snug">{describeLateStatus(late)}</p>
          )}
          <span className="inline-flex items-center gap-1.5 mt-2 text-[11.5px] text-ink-faint">
            <span
              className="w-1.5 h-1.5 rounded-full"
              style={{ backgroundColor: CATEGORY_TYPE_DOT[itemTypeKey] }}
            />
            {itemTypeDef.label}
            {categoryName ? ` · ${categoryName}` : ""}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={onRenew}
            className="text-[12.5px] font-medium text-ink-soft hover:text-brand hover:bg-brand-soft px-2.5 py-1.5 rounded-md transition"
          >
            Renew
          </button>
          <button
            onClick={onChecklist}
            className="text-[12.5px] font-medium text-ink-soft hover:text-brand hover:bg-brand-soft px-2.5 py-1.5 rounded-md transition"
          >
            Checklist
          </button>
          <RowActionsMenu onView={onView} onEdit={onEdit} onDelete={onDelete} />
        </div>
      </div>
    </div>
  );
}
