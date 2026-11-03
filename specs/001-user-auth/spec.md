# Feature Specification: User Authentication

**Feature Branch**: `001-user-auth`

**Created**: 2026-10-26

**Status**: Draft

**Input**: User description: "Users sign in to Mahoraga with either their Google account or an email and password. Email users sign up with an email and password and can sign in immediately, without verifying their email. They can reset a forgotten password by email. An unverified email/password account is never merged with a Google account that uses the same email address. Signed-out users who open any page other than the landing page are sent to the landing page. After signing in for the first time, a user lands on a profile setup page; returning users land on their dashboard. Users can sign out from any page. Sessions persist across browser restarts until the user signs out. Out of scope: profile content, account settings, and other login providers."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Sign up and sign in with email and password (Priority: P1)

A new visitor on the landing page creates an account with an email address and a password. They are signed in right away, without having to confirm their email, and land on the profile setup page. Later they come back, sign in with the same email and password, and land on their dashboard.

**Why this priority**: This is the one sign-in method that works with no third-party account, so it is the minimum needed for anyone to use Mahoraga.

**Independent Test**: Sign up with a fresh email and password, confirm arrival on profile setup; sign out, sign in again with the same credentials, confirm arrival on the dashboard.

**Acceptance Scenarios**:

1. **Given** a visitor with no account, **When** they sign up with a valid email and a password that meets the password rules, **Then** an account is created, they are signed in immediately, and they land on the profile setup page.
2. **Given** a visitor signing up, **When** they enter an email that already belongs to an email/password account, **Then** no new account is created and they see a message telling them to sign in or reset their password instead.
3. **Given** a visitor signing up, **When** they enter a malformed email or a password that does not meet the password rules, **Then** no account is created and they see which field needs fixing.
4. **Given** a user who has signed in before, **When** they sign in with their correct email and password, **Then** they land on their dashboard.
5. **Given** a user on the sign-in form, **When** they enter a wrong password or an email with no account, **Then** they are not signed in and see the same generic "email or password is incorrect" message in both cases.

---

### User Story 2 - Sign in with Google (Priority: P1)

A visitor chooses "Continue with Google" on the landing page, approves access in Google, and comes back to Mahoraga signed in. The first time they land on profile setup; afterwards they land on their dashboard.

**Why this priority**: Google sign-in is the fastest path for most students and is one of the two methods the feature promises.

**Independent Test**: Use a Google test account with no Mahoraga account, confirm arrival on profile setup; sign out, sign in with Google again, confirm arrival on the dashboard.

**Acceptance Scenarios**:

1. **Given** a visitor with no Mahoraga account, **When** they complete Google sign-in, **Then** an account is created from their Google identity, they are signed in, and they land on the profile setup page.
2. **Given** a user who has signed in with Google before, **When** they complete Google sign-in again, **Then** they are signed in to the same account and land on their dashboard.
3. **Given** a visitor who starts Google sign-in, **When** they cancel or deny access in Google, **Then** they return to the landing page, still signed out, with a short message that sign-in was cancelled.
4. **Given** an email/password account exists for an address that has never been verified, **When** someone completes Google sign-in with a Google account using that same address, **Then** the Google sign-in takes over the account: the person signing in with Google is signed in to it, the email/password credential stops working, and every session that was signed in with that password is ended.
5. **Given** an email/password account whose email has been verified (by completing a password reset), **When** someone completes Google sign-in with a Google account using that same address, **Then** Google is added as a second sign-in method for that account and the password keeps working.

---

### User Story 3 - Access control and landing pages (Priority: P1)

A signed-out person who opens any Mahoraga page other than the landing page (for example a bookmarked dashboard link) is sent to the landing page. Signed-in users reach pages normally, and a signed-in user who opens the landing page is taken to their dashboard.

**Why this priority**: Without this, private pages are exposed to anyone with a link. It protects every later feature.

**Independent Test**: While signed out, open several non-landing addresses directly and confirm each one shows the landing page and none of the protected content.

**Acceptance Scenarios**:

1. **Given** a signed-out person, **When** they open any page other than the landing page or the password reset pages, **Then** they are sent to the landing page and no content of the requested page is shown.
2. **Given** a signed-in user, **When** they open a protected page, **Then** the page is shown.
3. **Given** a signed-in user, **When** they open the landing page, **Then** they are taken to their dashboard.

---

### User Story 4 - Stay signed in and sign out (Priority: P2)

A signed-in user closes the browser and reopens Mahoraga days later; they are still signed in. When they want to leave, they sign out from whatever page they are on and end up on the landing page.

**Why this priority**: Persistent sessions and sign-out are expected conveniences and a basic safety control on shared computers, but sign-in itself delivers value without them.

**Independent Test**: Sign in, fully close and reopen the browser, confirm still signed in; then sign out from a non-dashboard page and confirm protected pages are no longer reachable.

**Acceptance Scenarios**:

1. **Given** a signed-in user, **When** they close and reopen the browser and return to Mahoraga, **Then** they are still signed in.
2. **Given** a signed-in user on any page, **When** they choose sign out, **Then** their session ends and they land on the landing page.
3. **Given** a user who has just signed out, **When** they use the browser back button or open a protected page, **Then** they are sent to the landing page and see no protected content.
4. **Given** a user signed in in two tabs, **When** they sign out in one tab, **Then** the next page load or action in the other tab treats them as signed out.

---

### User Story 5 - Reset a forgotten password (Priority: P2)

An email/password user who forgot their password asks for a reset from the sign-in form, receives an email with a reset link, sets a new password, and is signed in.

**Why this priority**: Without it, a forgotten password means a lost account, but it is used far less often than sign-in.

**Independent Test**: Request a reset for an existing email/password account, open the link from the email, set a new password, confirm the old password no longer works and the new one does.

**Acceptance Scenarios**:

1. **Given** an email/password account, **When** the user requests a password reset for that email, **Then** they receive an email containing a reset link.
2. **Given** any email address, **When** a reset is requested, **Then** the confirmation message is the same whether or not an account exists, so the page does not reveal which emails are registered.
3. **Given** a valid, unused, unexpired reset link, **When** the user opens it and sets a new password that meets the password rules, **Then** the password is changed, the old password stops working, and the user is signed in and taken to the page their sign-in status calls for (profile setup or dashboard).
4. **Given** a reset link that has expired or was already used, **When** the user opens it, **Then** they see that the link is no longer valid and can request a new one.
5. **Given** an account that only signs in with Google, **When** a reset is requested for its email, **Then** no password is created or changed for that account.

---

### Edge Cases

- **Same email on Google and an unverified email/password account**: Google takes over. Google has verified that the person controls the inbox; the password user has not. The password stops working and its sessions end, so a person who registered someone else's address can never get into that person's account. Anything already saved in the account stays with it.
- **Verified email**: Completing a password reset proves control of the inbox and marks the email as verified. A later Google sign-in with that address is added to the same account instead of taking it over.
- **Email/password sign-up for an address already used by a Google account**: No account is created; the visitor sees the same "an account already uses this email" message as any other duplicate sign-up, which points to Google sign-in and sign-in by email.
- **Email case and whitespace**: `Student@Example.com ` and `student@example.com` are treated as the same address.
- **Repeated failed sign-ins**: After repeated failed attempts for the same account in a short period, further attempts are temporarily slowed or blocked, with a message saying to try again later or reset the password.
- **Repeated reset requests**: Reset emails for the same address are rate limited; extra requests within the window show the same generic confirmation but send no extra email.
- **Email sending unavailable or over quota**: The user sees the same confirmation as any other reset request ("If an account uses this email, a reset link is on its way."), so a send failure never reveals that an account exists (FR-014). The confirmation also says that the email can take a few minutes and that they can request it again. The failure is recorded on the server so the team can see it.
- **Google service unavailable**: The user returns to the landing page with a message that Google sign-in is unavailable and that email sign-in still works.
- **Session ended elsewhere** (for example after a password reset): A user whose session is no longer valid is treated as signed out on their next page load or action and sent to the landing page.
- **Deep link while signed out**: After signing in, the user lands on profile setup or dashboard per the setup-completion rule (FR-019, FR-020), not on the originally requested page.
- **First sign-in abandoned**: A user who closes the profile setup page without finishing returns to profile setup, at the step they reached, on their next sign-in. *(Changed by feature 002, see specs/002-user-profile FR-012b: previously they landed on the dashboard.)*

## Requirements *(mandatory)*

### Functional Requirements

**Sign-up and sign-in**

- **FR-001**: The system MUST let a visitor create an account with an email address and a password.
- **FR-002**: The system MUST sign a new email/password user in immediately after sign-up, without requiring email verification.
- **FR-003**: The system MUST require passwords of at least 8 characters and reject passwords longer than 72 characters.
- **FR-004**: The system MUST treat email addresses case-insensitively and ignore leading and trailing whitespace, allowing at most one email/password account per address.
- **FR-005**: The system MUST let a user sign in with their email and password, and MUST show the same generic error for a wrong password and for an unknown email.
- **FR-006**: The system MUST let a visitor sign in with a Google account, creating a Mahoraga account the first time that Google identity is used.
- **FR-007**: The system MUST return a user who cancels or fails Google sign-in to the landing page, signed out, with an explanatory message.
- **FR-008**: The system MUST temporarily limit sign-in attempts for an account after repeated failures in a short period.
- **FR-009**: The system MUST offer Google and email/password as the only sign-in methods.

**Account separation**

- **FR-010**: The system MUST NEVER let an email/password credential whose email has not been verified sign in to an account that a Google identity with the same email address has signed in to.
- **FR-011**: When a Google sign-in uses the email of an email/password account whose email has not been verified, the system MUST let Google take over the account: disable the password so it no longer signs in, end every other session of the account, and sign the Google user in. When the email has been verified (a password reset was completed), the system MUST add Google as a second sign-in method and keep the password working.
- **FR-011a**: The system MUST NOT create an email/password account for an address that already belongs to any account, including a Google-only one.

**Password reset**

- **FR-012**: The system MUST let an email/password user request a password reset by entering their email address.
- **FR-013**: The system MUST email a reset link that expires after 1 hour and works only once.
- **FR-014**: The system MUST show the same confirmation after a reset request whether or not the email belongs to an account.
- **FR-015**: The system MUST rate limit reset emails per address.
- **FR-016**: After a successful reset, the system MUST reject the old password, sign the user in, and end all of that account's other sessions.
- **FR-017**: The system MUST NOT create or change a password for an account that signs in only with Google.

**Access control and routing**

- **FR-018**: The system MUST send a signed-out person who opens any page other than the landing page or the password reset pages to the landing page, without showing any content of the requested page.
- **FR-019**: The system MUST send a user to the profile setup page after every sign-in until their profile setup is complete, including right after sign-up. *(Changed by feature 002, FR-012b: was "after the first time that account ever signs in".)*
- **FR-020**: The system MUST send a user to their dashboard after every sign-in once their profile setup is complete. *(Changed by feature 002: was "after every later sign-in".)*
- **FR-021**: The system MUST send a signed-in user who opens the landing page to their dashboard.

**Sessions and sign-out**

- **FR-022**: The system MUST keep a user signed in across browser restarts until they sign out or their session is ended by a password reset.
- **FR-023**: The system MUST provide a sign-out control on every page shown to signed-in users.
- **FR-024**: On sign-out, the system MUST end the session in that browser and send the user to the landing page.
- **FR-025**: The system MUST treat a user with an ended session as signed out on their next page load or action in any tab.

### Key Entities

- **User Account**: One person's identity in Mahoraga. Holds a unique account identifier, the email address, whether that email is verified, whether the account has ever signed in before, whether profile setup is complete (used for post-sign-in routing; set by feature 002), and creation time.
- **Sign-in Method**: A way to sign in to a User Account: either an email/password credential or a Google identity. Each Google identity belongs to at most one account; each email/password credential belongs to exactly one account.
- **Session**: Proof that a browser is signed in to a User Account. It lasts until sign-out or until it is ended by a password reset.
- **Password Reset Request**: A single-use, time-limited link sent to an email address, tied to one User Account, recording when it was issued and whether it was used.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A new user can create an email/password account and reach the profile setup page in under 1 minute.
- **SC-002**: A returning user can sign in by either method and reach their dashboard in under 15 seconds.
- **SC-003**: In testing, 100% of direct visits by signed-out people to non-landing pages end on the landing page with no protected content shown.
- **SC-004**: In testing, 100% of sign-ins before profile setup is complete land on profile setup and 100% of sign-ins after it is complete land on the dashboard. *(Changed by feature 002: was first-ever vs later sign-ins.)*
- **SC-005**: A user who signed in remains signed in after closing and reopening the browser at least 7 days later, unless they signed out.
- **SC-006**: 95% of password reset emails arrive within 2 minutes of the request, and a user can finish a reset in under 3 minutes after the email arrives.
- **SC-007**: In testing, after a Google sign-in takes over an address, 100% of attempts to sign in with the old unverified password fail and 100% of that password's existing sessions are treated as signed out on their next page load.
- **SC-008**: 90% of test users complete sign-up or sign-in on their first attempt without help.

## Assumptions

- The landing page hosts the sign-in and sign-up entry points; the pages reached from a password reset email are also available to signed-out people, since they must work without a session.
- Post-sign-in routing follows profile setup completion: profile setup until it is complete, the dashboard after. What profile setup contains and when it counts as complete are defined by feature 002 (specs/002-user-profile). *(Changed by feature 002: "first time" used to mean the first sign-in ever.)*
- The dashboard and profile setup pages exist as destinations; their content is out of scope here.
- Password rules (8–72 characters, no further composition rules) follow common current guidance; they can be tightened later without changing the flows.
- Sign-out ends the session only in the current browser; "sign out everywhere" is not included.
- No idle timeout applies; sessions end only by sign-out or password reset, as the description says.
- Users of Google sign-in have a Google account with an email address.
- Password reset emails and sign-in run within free-tier service limits (Constitution Principle II); when a limit is hit, the request is refused instead of incurring cost. For sign-in the user is told to try again later. For reset emails the user sees the usual generic confirmation (see Edge Cases), and the failure is logged on the server.
- Users can only ever see their own account data (Constitution Principle V).
- Out of scope: profile content, account settings (including changing email or password while signed in, and deleting the account), email verification flows, and any sign-in provider other than Google.
