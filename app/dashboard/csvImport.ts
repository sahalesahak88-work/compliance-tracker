// CSV import/template helpers for the dashboard.
//
// The parsing and payload-building functions are pure so they can be
// unit tested; only downloadCSVTemplate touches the browser.

import {
  CATEGORY_TYPES as CATEGORY_TYPE_DEFS,
  type CategoryType as CategoryTypeDef,
} from "@/lib/categoryTypes";

// Minimal CSV parser — handles quoted fields containing commas.
export function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cur += ch;
      }
    } else {
      if (ch === '"') inQuotes = true;
      else if (ch === ",") {
        result.push(cur);
        cur = "";
      } else cur += ch;
    }
  }
  result.push(cur);
  return result;
}

export function parseCSV(text: string): Record<string, string>[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const headers = parseCSVLine(lines[0]).map((h) => h.trim().toLowerCase());
  return lines.slice(1).map((line) => {
    const values = parseCSVLine(line);
    const row: Record<string, string> = {};
    headers.forEach((h, i) => {
      row[h] = (values[i] || "").trim();
    });
    return row;
  });
}

// One CSV can carry rows for every enabled entity type — the `type`
// column tells the importer which fields to read for that row
// (matching typeKey values in categoryTypes.ts), so an Equipment row
// doesn't need an "authority" column filled in and a License row
// doesn't need "serialNumber". Unrecognized/blank `type` falls back
// to License/Permit for backward compatibility with older templates.
export const CSV_UNIVERSAL_HEADERS = ["name", "type", "category", "expiryDate", "notes"];

export function buildCSVTemplate(availableTypeDefs: CategoryTypeDef[]): string {
  const fieldKeys = Array.from(
    new Set(availableTypeDefs.flatMap((t) => t.fields.map((f) => f.key)))
  );
  const headers = [...CSV_UNIVERSAL_HEADERS, ...fieldKeys];

  const exampleRows = availableTypeDefs.map((t) => {
    const row: Record<string, string> = {
      name: `Example ${t.itemNameLabel}`,
      type: t.key,
      category: "Other",
      expiryDate: "2026-12-31",
      notes: "",
    };
    for (const field of t.fields) {
      row[field.key] = field.type === "date" ? "2025-01-01" : "";
    }
    return headers.map((h) => row[h] ?? "").join(",");
  });

  return [headers.join(","), ...exampleRows].join("\n");
}

export function downloadCSVTemplate(availableTypeDefs: CategoryTypeDef[]) {
  const csv = buildCSVTemplate(availableTypeDefs);
  const blob = new Blob([csv], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "compliance-import-template.csv";
  a.click();
  URL.revokeObjectURL(url);
}

// Each row can be a different entity type — read its `type` column
// (falling back to License/Permit for older template files that don't
// have one) and only pull the field keys that type actually defines,
// so a Staff row's "credentialType" never bleeds into a License row
// and vice versa.
export function buildImportPayload(
  rows: Record<string, string>[]
): Record<string, string | undefined>[] {
  return rows.map((r) => {
    const rawType = (r.type || r.typekey || "").trim();
    const typeDef = CATEGORY_TYPE_DEFS.find((t) => t.key === rawType) ?? CATEGORY_TYPE_DEFS[0];
    const entry: Record<string, string | undefined> = {
      name: r.name,
      typeKey: typeDef.key,
      category: r.category,
      expiryDate: r.expirydate || r["expiry date"] || r.expiry,
      notes: r.notes,
    };
    for (const field of typeDef.fields) {
      const key = field.key.toLowerCase();
      entry[field.key] = r[key] || r[field.label.toLowerCase()];
    }
    return entry;
  });
}
