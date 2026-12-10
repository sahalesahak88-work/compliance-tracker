import { describe, expect, it } from "vitest";
import {
  buildCSVTemplate,
  buildImportPayload,
  parseCSV,
  parseCSVLine,
} from "@/app/dashboard/csvImport";
import { CATEGORY_TYPES } from "@/lib/categoryTypes";

describe("parseCSVLine", () => {
  it("splits on commas", () => {
    expect(parseCSVLine("a,b,c")).toEqual(["a", "b", "c"]);
  });

  it("keeps commas and escaped quotes inside quoted fields", () => {
    expect(parseCSVLine('"Dubai, UAE","say ""hi""",x')).toEqual([
      "Dubai, UAE",
      'say "hi"',
      "x",
    ]);
  });

  it("keeps empty trailing fields", () => {
    expect(parseCSVLine("a,,")).toEqual(["a", "", ""]);
  });
});

describe("parseCSV", () => {
  it("lowercases headers, trims values and skips blank lines", () => {
    const rows = parseCSV("Name,ExpiryDate\r\n Trade License , 2026-12-31 \n\n");
    expect(rows).toEqual([{ name: "Trade License", expirydate: "2026-12-31" }]);
  });

  it("returns nothing without a data row", () => {
    expect(parseCSV("name,expiryDate")).toEqual([]);
    expect(parseCSV("")).toEqual([]);
  });
});

describe("buildImportPayload", () => {
  it("falls back to the first type when the type column is blank or unknown", () => {
    const [entry] = buildImportPayload([{ name: "X", type: "nope", expirydate: "2026-01-01" }]);
    expect(entry.typeKey).toBe(CATEGORY_TYPES[0].key);
    expect(entry.expiryDate).toBe("2026-01-01");
  });

  it("accepts the alternative expiry column names", () => {
    expect(buildImportPayload([{ name: "A", "expiry date": "2026-02-02" }])[0].expiryDate).toBe(
      "2026-02-02"
    );
    expect(buildImportPayload([{ name: "B", expiry: "2026-03-03" }])[0].expiryDate).toBe(
      "2026-03-03"
    );
  });

  it("reads only the fields the row's type defines", () => {
    const typeDef = CATEGORY_TYPES[1] ?? CATEGORY_TYPES[0];
    const field = typeDef.fields[0];
    const row: Record<string, string> = { name: "Y", type: typeDef.key, unrelated: "z" };
    if (field) row[field.key.toLowerCase()] = "value";

    const [entry] = buildImportPayload([row]);
    expect(entry.typeKey).toBe(typeDef.key);
    if (field) expect(entry[field.key]).toBe("value");
    expect(entry).not.toHaveProperty("unrelated");
  });
});

describe("buildCSVTemplate", () => {
  it("has the shared headers and one example row per type", () => {
    const csv = buildCSVTemplate(CATEGORY_TYPES);
    const [header, ...rows] = csv.split("\n");
    expect(header.split(",").slice(0, 5)).toEqual([
      "name",
      "type",
      "category",
      "expiryDate",
      "notes",
    ]);
    expect(rows).toHaveLength(CATEGORY_TYPES.length);
  });

  it("round-trips through the importer", () => {
    const rows = parseCSV(buildCSVTemplate(CATEGORY_TYPES));
    const payload = buildImportPayload(rows);
    expect(payload.map((p) => p.typeKey)).toEqual(CATEGORY_TYPES.map((t) => t.key));
  });
});
