// Single list of UAE issuing authorities a clinic deals with. Plain
// data (no node:sqlite import) so client components can use it too.
//
// The `value` is what gets stored in licenses.authority /
// clinics.authority. Keep values stable: renaming one needs a data
// migration in lib/db.ts (see the MOH -> MOHAP migration there).

export interface Authority {
  value: string;
  label: string;
}

export const AUTHORITIES: Authority[] = [
  { value: "DHA", label: "DHA (Dubai Health Authority)" },
  { value: "DHCR", label: "DHCR (Dubai Healthcare City)" },
  { value: "DOH", label: "DOH (Department of Health, Abu Dhabi)" },
  { value: "MOHAP", label: "MOHAP (Ministry of Health and Prevention)" },
  { value: "FANR", label: "FANR (radiation)" },
  { value: "Civil Defence", label: "Civil Defence" },
  { value: "DET", label: "DET (Dubai Economy and Tourism)" },
  { value: "ADDED", label: "ADDED (Abu Dhabi economic development)" },
  { value: "Municipality", label: "Municipality (medical waste, permits)" },
  { value: "RERA", label: "RERA (Ejari tenancy)" },
  { value: "Other", label: "Other" },
];

export const AUTHORITY_VALUES = AUTHORITIES.map((a) => a.value);

// Health regulators a clinic can be primarily licensed by (signup and
// Settings "Primary authority").
export const PRIMARY_REGULATORS: Authority[] = [
  { value: "DHA", label: "DHA (Dubai)" },
  { value: "DHCR", label: "DHCR (Dubai Healthcare City)" },
  { value: "DOH", label: "DOH (Abu Dhabi)" },
  { value: "MOHAP", label: "MOHAP (Sharjah, Ajman, UAQ, RAK, Fujairah)" },
];

export const PRIMARY_REGULATOR_VALUES = PRIMARY_REGULATORS.map((a) => a.value);

// Old stored values that were renamed. Applied by the migration in
// lib/db.ts and when reading values from old CSVs / scans.
export const RENAMED_AUTHORITIES: Record<string, string> = {
  MOH: "MOHAP",
  DHCC: "DHCR",
  DED: "DET",
};

export function normalizeAuthority(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  const renamed = RENAMED_AUTHORITIES[trimmed.toUpperCase()] ?? trimmed;
  const match = AUTHORITY_VALUES.find((v) => v.toLowerCase() === renamed.toLowerCase());
  return match ?? null;
}
