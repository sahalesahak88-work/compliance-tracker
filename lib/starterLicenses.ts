// Starter list: the licenses and permits a UAE clinic usually has to
// keep valid, offered at setup so clinics tick boxes instead of typing
// everything in. Plain data, safe for client components.
//
// Sources (checked Dec 2026):
// - MOHAP "Renew a health facility license" lists: trade license,
//   medical waste agreement, civil defence certificate, service price
//   list, radiation protection license (if applicable), Tatmeen and
//   Riayati registration; renewed yearly.
//   https://mohap.gov.ae/en/w/renew-a-health-facility-license
// - DHA "Manual for Licensing Health Facility" (2024) and DOH facility
//   licensing guidance: facility license renewed yearly, valid trade
//   license, Civil Defence approval, registered tenancy, medical waste
//   contract, FANR license for radiation equipment.
// Requirements change; the UI says to confirm with the authority.

export const EMIRATES = [
  "Dubai",
  "Abu Dhabi",
  "Sharjah",
  "Ajman",
  "Umm Al Quwain",
  "Ras Al Khaimah",
  "Fujairah",
] as const;
export type Emirate = (typeof EMIRATES)[number];

export interface StarterLicense {
  key: string;
  name: string;
  authority: string; // a value from lib/authorities.ts
  note: string;
  // Ticked by default. Items that only apply to some clinics start unticked.
  recommended: boolean;
}

// Emirate implied by the regulator. MOHAP covers several emirates, so
// the clinic picks one; Sharjah is just the first default.
export function defaultEmirateFor(regulator: string): Emirate {
  if (regulator === "DOH") return "Abu Dhabi";
  if (regulator === "MOHAP") return "Sharjah";
  return "Dubai";
}

const TRADE_LICENSE: Record<Emirate, { authority: string; issuer: string }> = {
  Dubai: { authority: "DET", issuer: "Dubai Economy and Tourism" },
  "Abu Dhabi": { authority: "ADDED", issuer: "Abu Dhabi Department of Economic Development" },
  Sharjah: { authority: "Other", issuer: "Sharjah Economic Development Department" },
  Ajman: { authority: "Other", issuer: "Ajman Department of Economic Development" },
  "Umm Al Quwain": { authority: "Other", issuer: "UAQ Department of Economic Development" },
  "Ras Al Khaimah": { authority: "Other", issuer: "RAK Department of Economic Development" },
  Fujairah: { authority: "Other", issuer: "Fujairah Department of Economic Development" },
};

const REGULATOR_NAMES: Record<string, string> = {
  DHA: "DHA",
  DHCR: "DHCR",
  DOH: "DOH",
  MOHAP: "MOHAP",
};

export function getStarterLicenses(regulator: string, emirate: Emirate): StarterLicense[] {
  const reg = REGULATOR_NAMES[regulator] ? regulator : "MOHAP";
  const items: StarterLicense[] = [
    {
      key: "facility",
      name: `Health facility license (${REGULATOR_NAMES[reg]})`,
      authority: reg,
      note: "Renewed every year.",
      recommended: true,
    },
  ];

  if (reg === "DHCR") {
    items.push({
      key: "trade",
      name: "Commercial license (DHCR)",
      authority: "DHCR",
      note: "Dubai Healthcare City commercial license.",
      recommended: true,
    });
  } else {
    const trade = TRADE_LICENSE[emirate];
    items.push({
      key: "trade",
      name: "Trade license",
      authority: trade.authority,
      note: `Issued by ${trade.issuer}. Must list all partners.`,
      recommended: true,
    });
  }

  items.push(
    {
      key: "civil_defence",
      name: "Civil Defence certificate",
      authority: "Civil Defence",
      note: "Fire and life safety certificate for the premises.",
      recommended: true,
    },
    {
      key: "medical_waste",
      name: "Medical waste collection agreement",
      authority: "Municipality",
      note:
        emirate === "Abu Dhabi"
          ? "With a Tadweer-approved contractor."
          : `With a ${emirate} Municipality-approved contractor.`,
      recommended: true,
    }
  );

  if (emirate === "Dubai") {
    items.push({
      key: "tenancy",
      name: "Ejari tenancy registration",
      authority: "RERA",
      note: "Registered tenancy contract for the clinic premises.",
      recommended: true,
    });
  } else {
    items.push({
      key: "tenancy",
      name: emirate === "Abu Dhabi" ? "Tawtheeq tenancy registration" : "Tenancy contract registration",
      authority: "Municipality",
      note: "Registered tenancy contract for the clinic premises.",
      recommended: true,
    });
  }

  items.push({
    key: "radiation",
    name: "Radiation protection license (FANR)",
    authority: "FANR",
    note: "Only if you use X-ray, CT, dental imaging or other radiation equipment.",
    recommended: false,
  });

  if (reg === "MOHAP") {
    items.push(
      {
        key: "price_list",
        name: "Approved service price list",
        authority: "MOHAP",
        note: "Required for facility license renewal.",
        recommended: true,
      },
      {
        key: "riayati",
        name: "Riayati registration",
        authority: "MOHAP",
        note: "Evidence of registration is needed for renewal. Use the date you plan to re-check it.",
        recommended: true,
      },
      {
        key: "tatmeen",
        name: "Tatmeen registration",
        authority: "MOHAP",
        note: "Medicine track-and-trace. Evidence is needed for renewal.",
        recommended: true,
      }
    );
  }

  return items;
}
