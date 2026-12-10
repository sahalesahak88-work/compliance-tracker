import { describe, expect, it } from "vitest";
import { csvEscape, neutralizeFormula } from "@/lib/csvExport";

describe("neutralizeFormula", () => {
  it.each(["=1+1", "+SUM(A1)", "-2+3", "@cmd", "\tx", "\rx", '=HYPERLINK("http://x","y")'])(
    "prefixes %j with a quote",
    (v) => {
      expect(neutralizeFormula(v)).toBe(`'${v}`);
    }
  );

  it.each(["Trade License", "2026-12-31", "-12", "+3.5", "42", "", "a=b"])(
    "leaves %j unchanged",
    (v) => {
      expect(neutralizeFormula(v)).toBe(v);
    }
  );
});

describe("csvEscape", () => {
  it("quotes commas, quotes and newlines", () => {
    expect(csvEscape('a,"b"')).toBe('"a,""b"""');
    expect(csvEscape("line1\nline2")).toBe('"line1\nline2"');
  });

  it("neutralizes formulas before quoting", () => {
    expect(csvEscape('=HYPERLINK("http://x","y")')).toBe(
      `"'=HYPERLINK(""http://x"",""y"")"`
    );
    expect(csvEscape("=1+1")).toBe("'=1+1");
  });

  it("keeps ISO dates and plain text intact", () => {
    expect(csvEscape("2026-12-31")).toBe("2026-12-31");
    expect(csvEscape("DHA Facility License")).toBe("DHA Facility License");
  });
});
