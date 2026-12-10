// Spreadsheet apps (Excel, LibreOffice, Google Sheets) run a cell as a
// formula when it starts with = + - @, and some also when it starts with
// a tab or carriage return. A license name like `=HYPERLINK(...)` would
// then execute when the export is opened. Prefixing a single quote makes
// the app show the text as-is.
const FORMULA_TRIGGER = /^[=+\-@\t\r]/;
// Plain numbers (e.g. -12 or +3.5) are left alone so they stay numeric.
const PLAIN_NUMBER = /^[+-]?\d+(\.\d+)?$/;

export function neutralizeFormula(val: string): string {
  if (FORMULA_TRIGGER.test(val) && !PLAIN_NUMBER.test(val)) {
    return `'${val}`;
  }
  return val;
}

export function csvEscape(raw: string): string {
  const val = neutralizeFormula(raw);
  if (/[",\n\r]/.test(val)) {
    return `"${val.replace(/"/g, '""')}"`;
  }
  return val;
}
