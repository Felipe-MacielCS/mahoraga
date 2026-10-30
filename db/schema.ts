import { sql } from "drizzle-orm";
import { boolean, integer, pgPolicy, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { authenticatedRole, authUsers } from "drizzle-orm/supabase";

// See specs/001-user-auth/data-model.md. RLS is on for every table (Constitution V).

export const users = pgTable(
  "users",
  {
    id: uuid()
      .primaryKey()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    // Set by the later profile feature; this feature routes on firstSignedInAt.
    profileSetupComplete: boolean("profile_setup_complete").notNull().default(false),
    firstSignedInAt: timestamp("first_signed_in_at", { withTimezone: true }),
    passwordSet: boolean("password_set").notNull().default(false),
    emailVerified: boolean("email_verified").notNull().default(false),
    // Open reset window: set by /auth/confirm, consumed by setNewPassword.
    passwordResetUntil: timestamp("password_reset_until", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    pgPolicy("users_select_own", {
      for: "select",
      to: authenticatedRole,
      using: sql`${table.id} = (select auth.uid())`,
    }),
  ],
).enableRLS();

// No policies: only the server (adminDb) can read or write it.
export const authRateLimits = pgTable("auth_rate_limits", {
  key: text().primaryKey(),
  windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
  count: integer().notNull(),
}).enableRLS();
