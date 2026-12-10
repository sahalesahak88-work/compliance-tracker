"use client";

import type { License } from "@/lib/models";
import { CATEGORY_TYPE_DOT, getTypeDef } from "@/lib/categoryTypes";
import ExportButton from "./ExportButton";
import ToolbarMenu from "./ToolbarMenu";
import type { CategoryFilter, SortOption } from "./licenseFilters";

function SearchIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" className="text-ink-faint">
      <circle cx="7" cy="7" r="5" stroke="currentColor" strokeWidth="1.5" />
      <path d="M11 11L14.5 14.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

interface Props {
  availableTypeKeys: string[];
  activeTab: CategoryFilter;
  onTabChange: (tab: CategoryFilter) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  sortBy: SortOption;
  onSortChange: (sort: SortOption) => void;
  view: "list" | "calendar";
  onViewChange: (view: "list" | "calendar") => void;
  licenses: License[];
  clinicName: string;
  importing: boolean;
  onDownloadTemplate: () => void;
  onImportClick: () => void;
  onUploadClick: () => void;
  showForm: boolean;
  onToggleForm: () => void;
}

export default function DashboardToolbar({
  availableTypeKeys,
  activeTab,
  onTabChange,
  searchQuery,
  onSearchChange,
  sortBy,
  onSortChange,
  view,
  onViewChange,
  licenses,
  clinicName,
  importing,
  onDownloadTemplate,
  onImportClick,
  onUploadClick,
  showForm,
  onToggleForm,
}: Props) {
  return (
    <>
      {/* Category-type tabs — only types this clinic enabled at onboarding */}
      <div className="flex flex-wrap items-center gap-2 mb-5">
        {(["All", ...availableTypeKeys] as CategoryFilter[]).map((tab) => (
          <button
            key={tab}
            onClick={() => onTabChange(tab)}
            className={`inline-flex items-center gap-1.5 text-[13px] font-medium rounded-full px-3.5 py-[7px] transition ${
              activeTab === tab
                ? "bg-ink text-white"
                : "bg-surface border border-line text-ink-soft hover:border-line-strong"
            }`}
          >
            {tab !== "All" && (
              <span
                className="w-1.5 h-1.5 rounded-full shrink-0"
                style={{ backgroundColor: activeTab === tab ? "#fff" : CATEGORY_TYPE_DOT[tab] }}
              />
            )}
            {tab === "All" ? "All" : getTypeDef(tab).label}
          </button>
        ))}
      </div>

      {/* Search + sort */}
      <div className="flex flex-col sm:flex-row gap-3 mb-8">
        <div className="relative flex-1">
          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none">
            <SearchIcon />
          </span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search by name or number…"
            className="w-full bg-surface border border-line rounded-lg pl-9 pr-3 py-2 text-[14px] focus:outline-none focus:ring-2 focus:ring-brand/25 focus:border-brand transition"
          />
        </div>
        <select
          value={sortBy}
          onChange={(e) => onSortChange(e.target.value as SortOption)}
          className="bg-surface border border-line rounded-lg px-3 py-2 text-[14px] focus:outline-none focus:ring-2 focus:ring-brand/25 focus:border-brand transition"
        >
          <option value="expiry">Sort by due date</option>
          <option value="name">Sort by name</option>
          <option value="type">Sort by type</option>
        </select>
        <div className="flex items-center gap-1 bg-surface border border-line rounded-lg p-1">
          <button
            onClick={() => onViewChange("list")}
            className={`px-3 py-[5px] rounded-[6px] text-[12.5px] font-medium transition ${
              view === "list" ? "bg-paper text-ink" : "text-ink-faint hover:text-ink-soft"
            }`}
          >
            List
          </button>
          <button
            onClick={() => onViewChange("calendar")}
            className={`px-3 py-[5px] rounded-[6px] text-[12.5px] font-medium transition ${
              view === "calendar" ? "bg-paper text-ink" : "text-ink-faint hover:text-ink-soft"
            }`}
          >
            Calendar
          </button>
        </div>
        <div className="flex items-center gap-2">
          <ExportButton licenses={licenses} clinicName={clinicName} />
          <ToolbarMenu
            importing={importing}
            onDownloadTemplate={onDownloadTemplate}
            onImportClick={onImportClick}
            onUploadClick={onUploadClick}
          />
          <button
            onClick={onToggleForm}
            className="bg-brand text-white text-[13px] font-medium rounded-lg px-4 h-9 hover:bg-brand-dark transition"
          >
            {showForm ? "Cancel" : "Add item"}
          </button>
        </div>
      </div>
    </>
  );
}
