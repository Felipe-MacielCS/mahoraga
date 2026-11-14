import "server-only";
import { z } from "zod";
import { parseEnv } from "./env";

// Server-only secrets. `server-only` makes importing this from a client
// component a build error, so these values never reach the browser.
// (SUPABASE_SERVICE_ROLE_KEY is used only by the test suites, not the app.)
const serverSchema = z.object({
  DATABASE_URL: z.url(),
});

export type ServerEnv = z.infer<typeof serverSchema>;

let cachedServerEnv: ServerEnv | undefined;

export function serverEnv(): ServerEnv {
  cachedServerEnv ??= parseEnv(serverSchema, {
    DATABASE_URL: process.env.DATABASE_URL,
  });
  return cachedServerEnv;
}
