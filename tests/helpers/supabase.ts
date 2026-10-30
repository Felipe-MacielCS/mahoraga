import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Test-only Supabase helpers. All addresses use the reserved .test domain, so
// no real person's data is ever involved (Constitution V).

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set; start Supabase and fill .env.local`);
  return value;
}

const noSession = { auth: { persistSession: false, autoRefreshToken: false } };

export function adminClient(): SupabaseClient {
  return createClient(required("NEXT_PUBLIC_SUPABASE_URL"), required("SUPABASE_SERVICE_ROLE_KEY"), noSession);
}

export function anonClient(): SupabaseClient {
  return createClient(required("NEXT_PUBLIC_SUPABASE_URL"), required("NEXT_PUBLIC_SUPABASE_ANON_KEY"), noSession);
}

let counter = 0;

export function uniqueEmail(tag: string): string {
  counter += 1;
  return `e2e+${tag}-${Date.now()}-${counter}@example.test`;
}

export async function createPasswordUser(email: string, password: string): Promise<string> {
  const { data, error } = await adminClient().auth.admin.createUser({ email, password, email_confirm: true });
  if (error || !data.user) throw new Error(`createUser failed: ${error?.message}`);
  return data.user.id;
}

export async function deleteUser(id: string): Promise<void> {
  await adminClient().auth.admin.deleteUser(id);
}

/** Signs in on a fresh client and returns it with its session. */
export async function signedInClient(email: string, password: string) {
  const client = anonClient();
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.session) throw new Error(`sign-in failed: ${error?.message}`);
  return { client, session: data.session };
}
