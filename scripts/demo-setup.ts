// Creates a demo clinic account (if missing) and fills it with seed data,
// so a fresh checkout / Codespace shows a populated dashboard right away.
//
// Usage: npx tsx scripts/demo-setup.ts
// Login afterwards: demo@example.com / demo1234

import { getUserByEmail, createClinic, createUser } from "../lib/models";
import { hashPassword } from "../lib/auth";

const EMAIL = "demo@example.com";
const PASSWORD = "demo1234";

async function main() {
  if (getUserByEmail(EMAIL)) {
    console.log(`Demo user ${EMAIL} already exists — skipping setup.`);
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
  console.log(`\nDemo login: ${EMAIL} / ${PASSWORD}`);
}

main();
