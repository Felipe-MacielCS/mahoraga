import { config } from "dotenv";

// Integration tests talk to the local Supabase stack (`npx supabase start`).
// In CI the variables come from the workflow environment instead.
config({ path: ".env.local", quiet: true });
