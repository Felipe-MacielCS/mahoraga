import "server-only";
import { createClient } from "@supabase/supabase-js";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { z } from "zod";
import { publicEnv } from "@/lib/env";
import { serverEnv } from "@/lib/env.server";
import * as schema from "./schema";

// DATABASE_URL connects as the privileged `postgres` role, which bypasses RLS.
// adminDb is for the named service operations in db/queries only; anything
// done on behalf of a user goes through withRls (research.md §R9).

function createDb() {
  // prepare: false — Supabase's transaction pooler doesn't support prepared statements.
  const client = postgres(serverEnv().DATABASE_URL, { prepare: false, max: 5 });
  return drizzle(client, { schema, casing: "snake_case" });
}

type Db = ReturnType<typeof createDb>;

// Reuse one pool across hot reloads in development.
const globalForDb = globalThis as unknown as { mahoragaDb?: Db };
export const adminDb: Db = globalForDb.mahoragaDb ?? createDb();
if (process.env.NODE_ENV !== "production") globalForDb.mahoragaDb = adminDb;

export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

const claimsSchema = z.looseObject({
  sub: z.uuid(),
  role: z.literal("authenticated"),
});

async function verifiedClaims(accessToken: string) {
  const { NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY } = publicEnv();
  const verifier = createClient(NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await verifier.auth.getClaims(accessToken);
  if (error || !data) throw new Error("withRls: access token could not be verified");
  return claimsSchema.parse(data.claims);
}

/**
 * Runs `fn` as the signed-in user: inside a transaction with the `authenticated`
 * role and that user's verified JWT claims, so RLS policies apply. `set local`
 * and `set_config(..., true)` end with the transaction.
 */
export async function withRls<T>(accessToken: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  const claims = await verifiedClaims(accessToken);
  return adminDb.transaction(async (tx) => {
    await tx.execute(
      sql`select set_config('request.jwt.claims', ${JSON.stringify(claims)}, true), set_config('request.jwt.claim.sub', ${claims.sub}, true)`,
    );
    await tx.execute(sql`set local role authenticated`);
    return fn(tx);
  });
}
