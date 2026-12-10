// Creates a demo clinic account (if missing) and fills it with seed data,
// so a fresh checkout / Codespace shows a populated dashboard right away.
//
// Usage: npx tsx scripts/demo-setup.ts
// Login afterwards: demo@example.com / demo1234 (or DEMO_PASSWORD if set,
// which a public deployment should always use).

import { getUserByEmail, createClinic, createUser, updateUserPassword, updateClinicPassword } from "../lib/models";
import { hashPassword } from "../lib/auth";

const EMAIL = "demo@example.com";
const PASSWORD = process.env.DEMO_PASSWORD || "demo1234";

async function main() {
  const existing = getUserByEmail(EMAIL);
  if (existing) {
    // On a public deployment, make sure an account created earlier with
    // the published default password gets the private one instead.
    if (process.env.DEMO_PASSWORD) {
      const hashed = await hashPassword(PASSWORD);
      updateUserPassword(existing.id, hashed);
      updateClinicPassword(existing.clinicId, hashed);
      console.log(`Demo user ${EMAIL} exists; password set from DEMO_PASSWORD.`);
    } else {
      console.log(`Demo user ${EMAIL} already exists — skipping setup.`);
    }
    return;
  }
  const hashedPassword = await hashPassword(PASSWORD);
  const clinic = createClinic({
    name: "Demo Clinic",
    authority: "DHA",
    email: EMAIL,
    hashedPassword,
  });
  createUser({
    clinicId: clinic.id,
    name: "Demo Clinic",
    email: EMAIL,
    hashedPassword,
    role: "owner",
  });
  process.argv[2] = EMAIL;
  await import("./seed-demo-data");
  console.log(`\nDemo login: ${EMAIL}${process.env.DEMO_PASSWORD ? "" : ` / ${PASSWORD}`}`);
}

main();
