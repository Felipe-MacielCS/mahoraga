// Creates (or recreates) a local demo account with a full fake profile, for
// trying resume tailoring by hand. Local Supabase only. Run from the repo root:
//
//   npm run seed:demo
//
// Sign in at http://localhost:3000 with:
//   email:    demo@example.test
//   password: demo-password-123
//
// The profile is tests/fixtures/tailoring/profiles/full.json (invented
// person "Morgan Example", Constitution V). Running it again deletes the demo
// account and everything it owns, then creates it fresh.

import { config } from "dotenv";
import { seedProfile } from "../tests/helpers/seed-profile.ts";
import { adminClient, createPasswordUser, deleteUser } from "../tests/helpers/supabase.ts";

config({ path: ".env.local", quiet: true });

const EMAIL = "demo@example.test";
const PASSWORD = "demo-password-123";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?/.test(url)) {
  console.error("seed:demo only runs against local Supabase (NEXT_PUBLIC_SUPABASE_URL must be localhost).");
  process.exit(1);
}

const { data, error } = await adminClient().auth.admin.listUsers({ perPage: 1000 });
if (error) throw new Error(`listUsers failed: ${error.message}`);
const existing = data.users.find((user) => user.email === EMAIL);
if (existing) await deleteUser(existing.id);

const userId = await createPasswordUser(EMAIL, PASSWORD);
await seedProfile(userId, "full");

console.log(`Demo account ready: ${EMAIL} (password in scripts/seed-demo.mts).`);
console.log("Sample job descriptions to paste: tests/fixtures/tailoring/jobs/*.txt");
