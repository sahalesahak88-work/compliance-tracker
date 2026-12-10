// Document scanning = sending an uploaded license file to an external
// AI service so it can read the name, number and dates for the add
// form. Uploads can contain personal data (Emirates ID, passport,
// staff details), so it is guarded twice:
//
// 1. Server config. SCAN_PROVIDER must name a provider, and for
//    Gemini the key must belong to a paid (billing-enabled) project,
//    confirmed by GEMINI_PAID_TIER=true. Google's free tier may use
//    prompts and files to improve its products; the paid tier does not.
//    With anything missing, scanning is off for every clinic.
// 2. Clinic opt-in. An owner/admin turns it on in Settings
//    (clinics.documentScanning), after reading the privacy notice.
//
// See docs/privacy-and-hosting.md.

export type ScanProvider = "gemini";

export interface ScanningConfig {
  provider: ScanProvider | null;
  // Shown to users so they know where files go.
  providerLabel: string | null;
  // Why scanning is unavailable on this server, if it is.
  unavailableReason: string | null;
}

export function getScanningConfig(env: NodeJS.ProcessEnv = process.env): ScanningConfig {
  const provider = (env.SCAN_PROVIDER ?? "").trim().toLowerCase();
  if (!provider || provider === "off") {
    return { provider: null, providerLabel: null, unavailableReason: "Document scanning is turned off on this server." };
  }
  if (provider !== "gemini") {
    return { provider: null, providerLabel: null, unavailableReason: `Unknown SCAN_PROVIDER "${provider}".` };
  }
  if (!env.GEMINI_API_KEY) {
    return { provider: null, providerLabel: null, unavailableReason: "GEMINI_API_KEY is not set." };
  }
  if (env.GEMINI_PAID_TIER !== "true") {
    return {
      provider: null,
      providerLabel: null,
      unavailableReason:
        "Set GEMINI_PAID_TIER=true once the key is on a paid Google Cloud project (free-tier keys may be used for training).",
    };
  }
  return { provider: "gemini", providerLabel: "Google Gemini API (paid tier, outside the UAE)", unavailableReason: null };
}

export function isScanningAvailable(
  clinic: { documentScanning?: number | null },
  env: NodeJS.ProcessEnv = process.env
): boolean {
  return getScanningConfig(env).provider !== null && clinic.documentScanning === 1;
}
