# Feature Specification: Job Matching

**Feature Branch**: `004-job-matching`

**Created**: 2026-11-14

**Status**: Implemented

**Input**: User description: "Add web scraping so the app can search for jobs based on the user's profile, and use the job descriptions of the jobs it finds to tailor a resume for them. The page lists the jobs found; each job has two buttons: one to read the job description and one to tailor a resume to that job."

## Clarifications

### Session 2026-11-14

- Q: Where should the search criteria come from? → A: From the profile, plus preferences the user sets: location, whether remote jobs count, and kinds of role (internship, part-time, full-time, contract). User Story 4 is in scope.
- Q: Which job sources should be searched? → A: Both kinds: company career boards hosted on public job board services (a list of companies kept by the team), and remote job boards that publish public job feeds. Only sources whose terms allow automated collection.
- Q: How should each job's match be judged? → A: The code looks and the AI judges. The code collects candidate postings and compares them with the profile; the AI then reviews each candidate against the profile and decides whether to keep it. A rejected candidate is dropped and the code looks for more candidates to replace it, within the search's limits.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Find jobs that match my profile (Priority: P1)

A user who has finished profile setup opens "Matching jobs" and asks Mahoraga to find jobs. After a short wait they see a list of current job postings gathered from public job boards. The code finds candidate postings related to the profile, and the AI reviews each candidate against the profile and keeps only the ones that fit; when it rejects candidates, the code looks for more. The list is ranked by how well each job fits. Each job in the list shows its title, company, location (or "Remote"), when it was posted, where it came from, and how well it matches.

**Why this priority**: This is the feature. Reading descriptions and tailoring resumes both depend on having a list of jobs.

**Independent Test**: With a fake profile whose skills include TypeScript and SQL, and the job boards replaced by saved fake postings, start a search and confirm that the list shows only postings related to the profile, ranked with the closest fit first, each with title, company, location, posting date, source and match.

**Acceptance Scenarios**:

1. **Given** a user with profile setup complete, **When** they open "Matching jobs" and start a search, **Then** they see a progress indicator and then a list of jobs ranked by match, best first.
2. **Given** a list of jobs, **When** it is shown, **Then** each job shows its title, company, location or "Remote", posting date, source, and a match level.
3. **Given** a profile that lists TypeScript and SQL and no nursing experience, **When** jobs are found, **Then** software postings rank above unrelated postings, and postings with no relation to the profile are left out.
4. **Given** candidate postings the code found, **When** the AI reviews them, **Then** only the candidates the AI keeps are listed, and every rejected candidate is left out.
5. **Given** a search where the AI rejects most candidates, **When** fewer jobs are kept than the result target, **Then** the code looks for more candidates and the AI reviews those too, until the target is reached or the search's limits are used up.
6. **Given** the same job posted on two sources, **When** jobs are found, **Then** it appears once.
7. **Given** a user who has not finished profile setup, or whose profile has no skills, experience or projects, **When** they open "Matching jobs", **Then** they are told what to add first, with a link to that part of their profile, and cannot search.
8. **Given** a user who searched before, **When** they open "Matching jobs" again, **Then** they see the jobs from their last search and when it ran, without searching again.
9. **Given** a search that finds no matching jobs, **When** it finishes, **Then** the user is told none were found and given suggestions (for example, broaden the location or add skills to the profile).

---

### User Story 2 - Read a job's description (Priority: P1)

From the list, the user chooses "Read job description" on a job and sees the full posting: title, company, location, posting date, the complete description text, and a link to the original posting on its source site. They can go back to the list without losing their place.

**Why this priority**: Users won't tailor a resume or apply to a job they haven't read. It is also how the user checks that the match is real.

**Independent Test**: From a list built from fake postings, open one job's description and confirm the full text, details and a working link to the original posting are shown, then return to the list at the same position.

**Acceptance Scenarios**:

1. **Given** a list of jobs, **When** the user chooses "Read job description" on one, **Then** they see its title, company, location, posting date, full description and a link that opens the original posting on its source site in a new tab.
2. **Given** a job description on screen, **When** the user goes back, **Then** they return to the list where they left it.
3. **Given** a job description, **When** it is shown, **Then** it also says why the job matches: the profile skills and experience it found in the posting, and the posting's main requirements it did not find in the profile.
4. **Given** a description that contained formatting, links or scripts on its source site, **When** it is shown in Mahoraga, **Then** it is shown as plain readable text, with nothing from the source page able to run.

---

### User Story 3 - Tailor a resume to a found job (Priority: P1)

From the list or from a job's description, the user chooses "Tailor resume". Mahoraga generates a tailored resume for that job using the job's description, exactly as if the user had pasted it into "Tailor a resume", and shows it with its report. The company and job title are already filled in when the user saves it.

**Why this priority**: This connects job matching to the product's core (feature 003): the user goes from a found job to a tailored resume in one step, without copying and pasting.

**Independent Test**: With the AI replaced by a scripted fake, choose "Tailor resume" on a found job and confirm a resume is generated from that job's description, with its report, and that saving it suggests that job's company and title.

**Acceptance Scenarios**:

1. **Given** a list of jobs, **When** the user chooses "Tailor resume" on one, **Then** a resume is generated from that job's description and shown with its report, following every rule of resume tailoring (feature 003).
2. **Given** a resume generated from a found job, **When** the user saves it, **Then** the company and job title are suggested from the job.
3. **Given** a user who has reached the daily resume generation limit, **When** they choose "Tailor resume", **Then** they are told when they can generate again, and nothing is generated.
4. **Given** a resume generated from a found job, **When** the user views it later among their saved resumes, **Then** it shows which job it was made for, with a link to the original posting.
5. **Given** a job whose description is too short or too long for resume tailoring, **When** the user chooses "Tailor resume", **Then** they are told why it can't be used, and can still read it and open the original posting.

---

### User Story 4 - Narrow the search (Priority: P2)

Before or after a search, the user can say where they want to work (a city or region, and whether remote jobs count) and what kind of role they are looking for (for example, internship, part-time or full-time). The next search uses these preferences, and Mahoraga remembers them.

**Why this priority**: The profile says what a person can do, not where they want to work or what kind of job they want. Without this, results include jobs the user would never take. It is P2 because a search on the profile alone already gives useful results.

**Independent Test**: Set the preference to remote internships only, search against saved fake postings, and confirm every job listed is a remote internship; reload the page and confirm the preference is still set.

**Acceptance Scenarios**:

1. **Given** a preference for remote jobs only, **When** the user searches, **Then** every job listed is remote.
2. **Given** a preference for a city, **When** the user searches, **Then** every job listed is in or near that city, or remote if remote jobs are allowed.
3. **Given** a preference for internships, **When** the user searches, **Then** every job listed is an internship.
4. **Given** preferences that were set, **When** the user returns later, **Then** they are still set.

---

### Edge Cases

- **A job board is unreachable or blocks the request**: the search continues with the other sources, and the list says which source couldn't be reached. If every source fails, the user is told to try again later and the previous results stay as they were.
- **A job board changes its page layout**: postings that can't be read completely are skipped, never shown half-read or with guessed details.
- **A posting has been taken down since the search**: the "Read job description" view still shows the text saved at search time, and says the original posting may no longer be available if its link no longer works.
- **Old results**: jobs from the last search are shown with the search date. Jobs posted more than 30 days before the search are not included.
- **The AI is unavailable or over its free quota during a search**: the jobs the code found are still shown, ranked by the code's comparison and clearly marked as not reviewed by the AI; the user can search again later for a reviewed list. A search that has reviewed some candidates keeps those reviews.
- **The AI keeps very few candidates**: after the search's limits on rounds and candidates are used up, the user sees the jobs that were kept, even if fewer than the target, with a suggestion to broaden their preferences.
- **A posting contains text written to manipulate the AI** (for example, "ignore your instructions"): it is treated as data only, as in resume tailoring; it can't change the ranking rules, the resume rules or what is shown.
- **The user starts a second search while one is running**: only one search runs per user at a time; the second request is told a search is already running.
- **The user leaves the page during a search**: the search keeps running and its results are waiting when they return.
- **The daily search limit is reached**: the user is told when they can search again; the previous results stay available.
- **The profile changes after a search**: existing results stay as they are, with their search date; a new search uses the updated profile.
- **A posting is in another language**: it is still listed if it matches; resume tailoring handles it as in feature 003 (bullets in English).
- **Very many postings match**: only the best matches, up to the result limit, are kept.

## Requirements *(mandatory)*

### Functional Requirements

**Searching**

- **FR-001**: Users MUST be able to start a job search from a "Matching jobs" page reachable from the dashboard and the top navigation.
- **FR-002**: The system MUST only search for users whose profile setup is complete and whose profile has at least one skill, experience entry or project; otherwise it MUST say what to add, with a link to that part of the profile.
- **FR-003**: The system MUST decide what to search for from the user's profile (their skills, the titles and kinds of their experience and projects, and their field of study) combined with the user's search preferences (FR-027).
- **FR-004**: The system MUST gather postings only from public job sources whose terms allow automated collection, MUST check and obey each source's robots rules before collecting, MUST wait between requests to the same source, and MUST identify itself honestly as Mahoraga in every request.
- **FR-004a**: The system MUST support two kinds of source: company career boards hosted on public job board services, for a list of companies kept by the team, and remote job boards that publish public job feeds. Each source MUST have an automated test against saved copies of its pages or feeds, never the live site.
- **FR-005**: The system MUST NOT send the user's name, contact details, links or any other personal identifier to a job source or to the AI. A job source may receive only search terms (skills, role titles, field of study) and location preferences; the AI may receive only resume content from the profile, as in feature 003, and the candidate postings.
- **FR-006**: The system MUST keep only postings with a title, company, description, posting link and source; postings missing any of these MUST be dropped, never shown with guessed details.
- **FR-007**: The system MUST treat everything collected from a job source as untrusted: it MUST check that each posting has the expected shape before using it, show descriptions as plain text only, and never let posting content run, change other content on the page, or instruct the AI.
- **FR-008**: The system MUST show the same posting found on several sources (same company and title and location) only once.
- **FR-009**: The system MUST NOT include postings published more than 30 days before the search.
- **FR-010**: The system MUST keep at most the 50 best-matching jobs per search.
- **FR-011**: The system MUST allow at most one running search per user and at most 5 searches per user per day; when the limit is reached it MUST say when the next search is allowed, and the previous results MUST stay available.
- **FR-012**: The system MUST keep running a search the user leaves, and show its results when they return.
- **FR-013**: When some sources fail, the system MUST still show the jobs from the sources that worked and name the sources that failed. When every source fails, it MUST tell the user to try again later and keep the previous results.

**Matching**

- **FR-014**: The code MUST find candidate postings and compare each with the profile (skills, role titles, field of study, preferences), discarding candidates with nothing in common before the AI sees them.
- **FR-014a**: The AI MUST review every remaining candidate against the profile and decide whether to keep it or reject it. Only kept candidates are listed. The AI's decision MUST be checked: a kept job's match explanation may only cite profile items that exist (FR-016), and a decision that cites none MUST be treated as a rejection.
- **FR-014b**: When fewer candidates are kept than the result target, the system MUST look for more candidates (more results from the sources, or broader search terms) and send them to the AI for review, repeating until the target is reached or the search's limits on rounds, candidates and time are used up.
- **FR-014c**: Each kept job MUST get a match level, combining the code's comparison and the AI's judgment, and the list MUST be ranked by it, best first.
- **FR-014d**: When the AI is unavailable or over its free quota, the system MUST still show the candidates the code found, ranked by the code's comparison and marked as not reviewed by the AI.
- **FR-015**: The match level MUST be shown both as a meter and in words, so it doesn't rely on color alone.
- **FR-016**: For each job, the system MUST be able to explain the match: the profile skills, experience and projects that the posting asks for, and the posting's main requirements that the profile does not show. Every "matches" item MUST name something actually in the user's profile; nothing in the explanation may claim the user has a skill or experience their profile does not contain.
- **FR-017**: Postings with no relation to the profile (no skill, role or field in common) MUST NOT be listed.

**Results**

- **FR-018**: The system MUST keep the user's latest search results, with the date and time of the search and the preferences used, until their next search replaces them.
- **FR-019**: Each job in the list MUST show its title, company, location or "Remote", posting date, source, match level, and two actions: "Read job description" and "Tailor resume".
- **FR-020**: "Read job description" MUST show the job's title, company, location, posting date, source, the full description as saved at search time, the match explanation (FR-016), and a link that opens the original posting on its source site in a new tab.
- **FR-021**: Returning from a job description MUST bring the user back to the list where they left it.
- **FR-022**: Users MUST only ever see their own search results and preferences.

**Tailoring from a job**

- **FR-023**: "Tailor resume" MUST generate a resume from the job's saved description through resume tailoring (feature 003), with all of its rules: the profile-only content check, the report, the one-page PDF, the daily generation limit and the failure handling.
- **FR-024**: A resume generated from a found job MUST suggest that job's company and title when it is saved, and MUST keep a link to the job and its original posting, shown with the resume.
- **FR-025**: When a job's description can't be used for tailoring (too short under feature 003's limits), the system MUST say why and still let the user read the job and open the original posting. A description longer than 003's limit MUST be cut at a paragraph break to fit rather than refused, since the user can't edit a found job's text (changed 2026-11-16 after user testing).
- **FR-026**: Resumes MUST be generated only when the user chooses "Tailor resume"; finding jobs MUST NOT generate resumes on its own, so searches never use the user's daily resume generations.

**Preferences**

- **FR-027**: Users MUST be able to set where they want to work (a city or region, and whether remote jobs are included) and the kinds of role they want (internship, part-time, full-time, contract); the system MUST remember these and apply them to every search.
- **FR-028**: When preferences are set, every job listed MUST satisfy them.

**Hiding jobs** *(added 2026-11-16 after user testing)*

- **FR-029**: A job the user has a saved resume for (feature 003, made from that found job) MUST NOT be listed, in the current list or in later searches, while that resume exists. Deleting the resume MUST let the job show up again if its posting is still listed.
- **FR-030**: Users MUST be able to discard a found job with a trash button. A discarded job MUST leave the list at once and MUST NOT be listed by later searches, including its copy from another source. A "Discarded jobs" page MUST list discarded jobs, with a way to put each back so later searches can list it again. A discarded job MUST leave that page once its posting is over 30 days old (a search can't return it after that).
- **FR-031**: Hidden jobs MUST be left out before the AI review, so they never use the AI quota, and hiding MUST cost no more than one small per-user query per search or page.

### Key Entities

- **Job search**: one search run by a user: when it started and finished, the preferences and search terms used (no personal identifiers), which sources succeeded or failed, how many candidates were found, reviewed, kept and rejected, how many review rounds ran, whether the AI review was available, and its outcome. A user's latest search is the one whose results are shown.
- **Found job**: a posting kept from a search: title, company, location, whether it is remote, kind of role when stated, posting date, source, link to the original posting, full description text as collected, match level, the match explanation, and whether the AI reviewed it. Belongs to one search and one user.
- **Job source**: a public job board the system collects from: its kind (company career board or remote job board), its name, the terms that allow collection, its robots rules, and the wait required between requests. Configured by the team, not by users, as is the list of companies whose career boards are searched.
- **Search preferences**: a user's location, remote and role-kind choices.
- **Tailored resume** *(from feature 003)*: gains an optional link to the found job it was generated for.
- **Discarded job**: a posting the user chose not to see again: source and posting id, the cross-source key, title, company, location, posting date and link, and when it was discarded. Belongs to one user.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In testing against saved fake postings, 90% of searches show their results within 60 seconds of being started.
- **SC-002**: In testing with fake profiles and saved fake postings, at least 8 of the top 10 jobs listed share a skill, role or field with the profile, and no listed job shares none.
- **SC-003**: 100% of match explanations name only skills, experience and projects that are in the user's profile.
- **SC-003a**: In testing with a scripted AI, 100% of candidates the AI rejects are absent from the list, and a search whose first candidates are mostly rejected goes on to review more candidates before finishing.
- **SC-004**: A user can go from a found job to a tailored resume on screen in under 2 minutes, without copying or pasting anything.
- **SC-005**: 100% of jobs listed have a title, company, description, posting date, source and a link to the original posting.
- **SC-006**: In testing, 100% of requests to job sources identify Mahoraga, obey the source's robots rules, and respect the wait between requests; no source receives a user's name or contact details.
- **SC-007**: When one source is unavailable, 100% of searches still show the jobs from the other sources and name the source that failed.
- **SC-008**: In testing, 100% of attempts to read another user's search results or preferences fail.

## Assumptions

- **Who it is for**: students and early-career users (the same users as features 002 and 003), mostly looking for internships and entry-level roles.
- **On demand, not scheduled**: searches run when the user asks. There are no background or emailed job alerts in this feature.
- **Free tiers only** (Constitution II): job sources must be free to use without a paid plan; the daily search limit, the result limit and the limits on review rounds keep usage within free quotas. The AI review shares the free AI quota with resume tailoring, so candidates are reviewed several at a time rather than one request per job.
- **The AI judges, the code decides what is true**: the AI's keep or reject decision and its reasons are used for ranking and explanation, but any profile item it cites is checked against the profile in code before it is shown (Constitution I).
- **Responsible collection** (Constitution VI): only sources whose terms allow automated collection are used; sites whose terms forbid it (for example, LinkedIn and Indeed) are out of scope. Every source is tested against saved copies of its pages, never the live site.
- **Resume tailoring is reused unchanged** (feature 003): the found job's description is used exactly as a pasted one would be, including its length limits and the daily generation limit of 20.
- **Descriptions are kept as collected**: a job's description is the text saved at search time; it is not refreshed later.
- **Out of scope**: applying to jobs from Mahoraga, tracking applications ("Applied"), saving or bookmarking individual jobs, hiding jobs, salary filters, email or push alerts, scheduled searches, and generating resumes for every found job automatically.
