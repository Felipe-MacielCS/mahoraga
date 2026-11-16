import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import postgres from "postgres";

// Ensures the dedicated e2e account exists as a returning email/password user,
// with the password from E2E_TEST_PASSWORD and profile setup complete (so it
// signs in to the dashboard; feature 002 FR-012b). Safe to run repeatedly.
// Returns a teardown that empties the job cache (feature 004): the local
// database is shared with `npm run dev`, which would otherwise show the fake
// postings, and treat the fake sources as fresh, for 12 hours.
export default async function globalSetup() {
  config({ path: ".env.local", quiet: true });
  const env = (name: string) => {
    const value = process.env[name];
    if (!value) throw new Error(`${name} is not set; see .env.example`);
    return value;
  };

  const email = env("E2E_TEST_EMAIL");
  const password = env("E2E_TEST_PASSWORD");
  const admin = createClient(env("NEXT_PUBLIC_SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const sql = postgres(env("DATABASE_URL"), { prepare: false, max: 1 });

  try {
    const [existing] = await sql<{ id: string }[]>`select id from auth.users where email = ${email}`;
    let id = existing?.id;
    if (id) {
      const { error } = await admin.auth.admin.updateUserById(id, { password });
      if (error) throw error;
    } else {
      const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
      if (error || !data.user) throw error ?? new Error("createUser returned no user");
      id = data.user.id;
    }
    await sql`
      update public.users
      set password_set = true, first_signed_in_at = coalesce(first_signed_in_at, now()), password_reset_until = null,
          profile_setup_complete = true
      where id = ${id}`;
    await sql`delete from public.auth_rate_limits where key = ${`signin:${email}`} or key = ${`reset:${email}`}`;
  } finally {
    await sql.end();
  }

  return async () => {
    const teardown = postgres(env("DATABASE_URL"), { prepare: false, max: 1 });
    try {
      await teardown`delete from public.job_postings`;
      await teardown`delete from public.job_source_state`;
    } finally {
      await teardown.end();
    }
  };
}
