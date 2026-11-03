# Feature Specification: User Profile

**Feature Branch**: `002-profile`

**Created**: 2026-11-02

**Status**: Implemented

**Input**: User description: "User profile: a signed-in user builds and edits the profile their resumes will be generated from: contact details, experience, projects, education, skills and transcript. Contact details come first: full name (required), preferred name to show on the resume (optional), contact email (required, starts as the sign-in email, can be changed), phone (optional), and optional links for LinkedIn, GitHub and a portfolio or personal website. No location. Every profile entry has a permanent ID so a generated resume bullet can be traced back to the exact entries it came from; IDs are never reused or renumbered when entries are edited. Users can only see and change their own profile. The profile flow starts on the profile setup page that new users land on after their first sign-in, and returning users can edit their profile later."

## Clarifications

### Session 2026-11-02

- Q: When a user closes the tab in the middle of a setup step without pressing Save or Next, should what they typed be kept? → A: Yes. Drafts are auto-saved a few seconds after the user stops typing; field checks still run when they press Save or Next.
- Q: Should users choose the order of entries in each section, or should the app sort them? → A: Experience and education are sorted by date automatically; users set the order of projects and skills themselves.
- Q: Should each experience entry say what kind of role it was? → A: Yes, as an optional free-text label the user types (for example "Internship" or "Volunteer").
- Q: What kinds of grades should a transcript course accept, and can a course be listed before it has a grade? → A: Grades are optional: a letter grade (A+ through F), Pass, Fail, Withdrawn, or none for a course in progress. The degree's overall GPA is entered by the user on the education entry, not calculated from course grades.
- Q: Should the skills or tools listed on a project be connected to the Skills section? → A: Yes. The user picks from their skills or types a new one, and a new one is also added to their Skills section.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Enter contact details (Priority: P1)

A new user lands on the profile setup page after their first sign-in. The first thing they see is a short contact form: full name, preferred name, contact email (already filled in with their sign-in email), phone, and links for LinkedIn, GitHub and a portfolio or personal website. Only the full name and contact email are required. They save it and move on.

**Why this priority**: The contact details are the header of every resume. Without at least a name and an email, no resume can be produced, and this is the first step of the setup flow.

**Independent Test**: Sign up with a fresh account, fill in only the full name, save, reload the page, and confirm the name is still there and the contact email shows the sign-in email.

**Acceptance Scenarios**:

1. **Given** a new user on the profile setup page, **When** the contact form appears, **Then** the contact email is pre-filled with their sign-in email and every other field is empty.
2. **Given** a user on the contact form, **When** they enter a full name and save without filling any optional field, **Then** the contact details are saved and they continue to the next setup step.
3. **Given** a user on the contact form, **When** they try to save with an empty full name or an empty or malformed contact email, **Then** nothing is saved and they see which field needs fixing.
4. **Given** a user on the contact form, **When** they enter a phone number or a link that is not valid (for example a LinkedIn link that is not a LinkedIn address), **Then** nothing is saved and they see which field needs fixing.
5. **Given** a user who entered a preferred name, **When** their contact details are shown, **Then** the preferred name is shown as the name that will appear on resumes, and the full name is still kept.
6. **Given** a user who changes the contact email to a different address, **When** they save, **Then** the new address is used as the resume contact email and their sign-in email does not change.

---

### User Story 2 - Guided setup, and editing the profile later (Priority: P1)

After contact details, the setup page walks the user through the other sections in order: experience, education, projects, skills and transcript. Each of those sections can be skipped. When the user finishes or skips the last section they land on their dashboard. Later, from any signed-in page, they can open their profile and add, change or remove anything.

**Why this priority**: The profile is only useful if it can grow over time. Users rarely have everything ready at sign-up, so skipping and coming back must work.

**Independent Test**: Complete contact details, skip every other section, confirm arrival on the dashboard; then open the profile from the navigation and confirm the saved contact details are shown and can be changed.

**Acceptance Scenarios**:

1. **Given** a user who saved their contact details during setup, **When** they skip every remaining section, **Then** they land on their dashboard and their profile setup counts as complete.
2. **Given** a user part way through setup, **When** they close the browser and come back, **Then** everything they had already saved is still there.
3. **Given** a user who left setup before finishing it, **When** they sign in again, **Then** they land on the profile setup page at the step they had reached, with every answer they saved already filled in, instead of on the dashboard.
4. **Given** a user who has finished setup, **When** they sign in again, **Then** they land on their dashboard.
5. **Given** a signed-in user on any page, **When** they choose the profile link in the navigation, **Then** they see every section of their profile with what they have saved so far.
6. **Given** a user viewing their profile, **When** they edit any section and save, **Then** the change is shown immediately and is still there after reloading.
7. **Given** a user typing in a form, **When** they stop typing for a few seconds, **Then** what they typed is saved as a draft and they see that it was saved.
8. **Given** a user who closed the tab in the middle of a form, **When** they come back to that form, **Then** what they had typed is filled back in, including fields that did not pass the field checks yet.
9. **Given** a user whose latest typing has not been saved as a draft yet (for example the connection is down), **When** they try to leave the page, **Then** they are warned that their latest changes will be lost.

---

### User Story 3 - Add work experience (Priority: P1)

A user adds the jobs, internships and volunteer roles they have held. Each one has a title, an organization, start and end dates (or "current"), an optional label for the kind of role (for example "Internship" or "Volunteer"), and a list of things they did or achieved. They can add several, edit them later, and remove ones they no longer want.

**Why this priority**: Experience is the core content of most resumes and the main source of resume bullets.

**Independent Test**: Add two experience entries, edit one, delete the other, reload, and confirm only the edited entry remains with its changes.

**Acceptance Scenarios**:

1. **Given** a user on the experience section, **When** they add an entry with a title, organization, start date and at least one accomplishment and save, **Then** the entry appears in their experience list.
2. **Given** a user adding an experience entry, **When** they mark it as current, **Then** no end date is required and the entry is shown as ongoing.
3. **Given** a user adding an experience entry, **When** the end date is before the start date, or a required field is missing, **Then** nothing is saved and they see which field needs fixing.
4. **Given** a user with several experience entries, **When** they view the list, **Then** entries are ordered with current roles first, then by most recent end date.
5. **Given** a user editing an existing entry, **When** they change any field and save, **Then** the entry keeps the same identity it had before (see FR-020).
6. **Given** a user deleting an entry, **When** they confirm the deletion, **Then** the entry is removed from their profile; when they cancel, nothing changes.

---

### User Story 4 - Add education (Priority: P2)

A user adds the schools they attended: the school, the degree or credential, the field of study, dates or expected graduation, and optionally their GPA and honors.

**Why this priority**: Education is required on nearly every student resume, but a profile with contact details and experience already produces a usable resume.

**Independent Test**: Add one education entry with an expected graduation date in the future, reload, and confirm it is shown as in progress.

**Acceptance Scenarios**:

1. **Given** a user on the education section, **When** they add an entry with a school and a degree or credential and save, **Then** the entry appears in their education list.
2. **Given** a user adding education, **When** they enter a graduation date in the future, **Then** the entry is shown as expected graduation.
3. **Given** a user with several education entries, **When** they view the list, **Then** entries are ordered with in-progress schools first, then by most recent end or graduation date.
4. **Given** a user adding education, **When** they enter a GPA outside 0.0 to the maximum of the scale they chose, **Then** nothing is saved and they see that the GPA needs fixing.
5. **Given** a user with education entries, **When** they edit or delete one, **Then** the same rules apply as for experience (identity kept on edit, confirmation on delete).

---

### User Story 5 - Add projects (Priority: P2)

A user adds personal, school or team projects: a name, what they did, optional dates, the skills or tools used, and an optional link.

**Why this priority**: Projects matter most for students with little work experience, but they are not needed for a first usable resume.

**Independent Test**: Add a project with a link and two accomplishments, reload, and confirm it is listed with its link.

**Acceptance Scenarios**:

1. **Given** a user on the projects section, **When** they add a project with a name and at least one accomplishment and save, **Then** the project appears in their projects list.
2. **Given** a user adding a project, **When** they enter a link that is not a valid web address, **Then** nothing is saved and they see that the link needs fixing.
3. **Given** a user with projects, **When** they edit or delete one, **Then** the same rules apply as for experience.
4. **Given** a user adding the skills used on a project, **When** they pick a skill already in their Skills section, **Then** the project is linked to that skill and no new skill is created.
5. **Given** a user adding the skills used on a project, **When** they type a skill that is not in their Skills section yet, **Then** it is added to their Skills section (at the end) and linked to the project; if it matches an existing skill apart from capitalization or spaces, the existing skill is used instead.
6. **Given** a user with several projects, **When** they move a project to a new position, **Then** the new order is kept after reloading, and every project keeps its identity.

---

### User Story 6 - List skills (Priority: P2)

A user lists their skills (for example programming languages, tools, spoken languages), optionally grouped into categories.

**Why this priority**: Skills feed the skills section of the resume and later job matching, but they are quick to add and not needed for a first resume.

**Independent Test**: Add three skills, try to add one of them again with different capitalization, and confirm the duplicate is refused.

**Acceptance Scenarios**:

1. **Given** a user on the skills section, **When** they add a skill name and save, **Then** it appears in their skills list.
2. **Given** a user who already has a skill, **When** they add the same skill again with different capitalization or extra spaces, **Then** it is not added twice and they are told it is already listed.
3. **Given** a user with skills, **When** they remove one, **Then** it no longer appears in their profile; if any projects use it, they are told which ones first, and after confirming it is removed from those projects too.
4. **Given** a user with several skills, **When** they move a skill to a new position, **Then** the new order is kept after reloading.

---

### User Story 7 - Add a transcript (Priority: P3)

A student records the courses they took at a school in their education section, with the term, the grade and the credits, so resumes can mention relevant coursework. They can type the courses in one by one, or upload their transcript as a PDF: the courses found in it are pre-filled for them to review, correct and confirm.

**Why this priority**: Relevant coursework is a nice addition to student resumes but the least essential section.

**Independent Test**: For an existing education entry, upload a fake sample transcript PDF, correct one pre-filled course, confirm, reload, and confirm the courses are listed under that school with the correction; then add one more course by hand.

**Acceptance Scenarios**:

1. **Given** a user with at least one education entry, **When** they add a course with a title and term to that school's transcript by hand and save, **Then** the course appears under that school.
2. **Given** a user with no education entries, **When** they open the transcript section, **Then** they are told to add a school first.
3. **Given** a user who uploads a transcript PDF for a school, **When** reading it finishes, **Then** they see the courses found in it as an editable list, and nothing is added to their profile yet.
4. **Given** a user adding a course they are taking now, **When** they leave the grade empty and save, **Then** the course is saved and shown as in progress.
5. **Given** a user reviewing courses read from an upload, **When** they edit, remove or add rows and confirm, **Then** exactly the confirmed courses are added to that school's transcript; when they cancel, nothing is added.
6. **Given** a user who uploads a file that is not a PDF, is too large, or from which no courses can be read, **When** the upload finishes, **Then** they see why, nothing is added, and they can enter courses by hand instead.
7. **Given** a user who deletes an education entry that has courses, **When** they confirm, **Then** they are warned first that its courses will also be removed.

---

### Edge Cases

- **Profile belongs to one user only**: A user can never see, change or delete another user's profile or entries, even by guessing an address or an entry's identifier. Attempts behave as if the entry does not exist.
- **Sign-in email changes later**: The contact email is a separate value. Once the user has saved contact details, it never changes on its own.
- **Preferred name left empty**: The full name is used on resumes.
- **Links entered without `https://`**: `linkedin.com/in/example` is accepted and stored as a full web address.
- **Very long text**: Text fields have length limits (see Assumptions); input over the limit is refused with a message saying how long it can be.
- **Leading and trailing spaces**: Spaces around any entered value are ignored, and a field containing only spaces counts as empty.
- **Two tabs editing the same entry**: The last save wins; neither save creates a second copy of the entry.
- **Deleted entries**: A deleted entry's identifier is never given to another entry, even if a new entry with the same content is added later.
- **Setup abandoned part way**: On every sign-in until setup is finished, the user is sent back to the profile setup page at the step they had reached, with their saved answers filled in. Steps they had skipped stay skipped. This replaces feature 001's rule that every later sign-in goes to the dashboard (see Assumptions).
- **Signed-in user opens the dashboard before finishing setup**: The dashboard is shown with a reminder that setup is not finished and a link back to the step they reached.
- **Transcript upload contains personal details** (name, student ID, address, date of birth): These are never added to the profile and never sent to any AI service; only course information is kept.
- **Transcript reading fails or takes too long** (for example a damaged file, or a very large one that takes too long to read): The user is told the file could not be read and can enter courses by hand.
- **Upload shows a grade outside the accepted list** (for example a number or another country's scale): The row is pre-filled with no grade and highlighted, so the user picks one of the accepted grades or leaves it empty.
- **Uploading the same transcript twice**: Courses that exactly match ones already on that school's transcript are marked as duplicates in the review list and are not added unless the user keeps them.
- **Save fails** (for example the connection drops): The user sees that the save did not go through, and what they typed stays in the form so they can try again. Draft auto-saving retries once the connection is back.
- **Draft and saved entry differ**: When a user edits a saved entry, the draft holds the edits and the saved entry stays unchanged until they save. Choosing "discard changes" deletes the draft and shows the saved entry again.

## Requirements *(mandatory)*

### Functional Requirements

**Contact details**

- **FR-001**: The system MUST let a user save contact details made up of full name, preferred name, contact email, phone, LinkedIn link, GitHub link and portfolio or personal website link.
- **FR-002**: The system MUST require a full name and a contact email; all other contact fields MUST be optional.
- **FR-003**: The system MUST pre-fill the contact email with the user's sign-in email the first time the contact form is shown, and MUST let the user change it without changing their sign-in email.
- **FR-004**: The system MUST check that the contact email is a well-formed email address.
- **FR-005**: The system MUST accept phone numbers in common formats, including an international country code, and MUST refuse values that cannot be a phone number.
- **FR-006**: The system MUST accept a LinkedIn link only if it points to LinkedIn, a GitHub link only if it points to GitHub, and a portfolio link only if it is a valid web address; links entered without a scheme MUST be stored as secure web addresses.
- **FR-007**: The system MUST treat the preferred name, when present, as the name shown on resumes, and the full name otherwise.
- **FR-008**: The system MUST NOT collect a location or address as part of the contact details.

**Setup flow and editing**

- **FR-009**: The profile setup page MUST present contact details first, then experience, education, projects, skills and transcript, in that order.
- **FR-010**: The system MUST let the user skip every setup section except contact details.
- **FR-011**: The system MUST mark profile setup as complete once contact details are saved and the user has finished or skipped the remaining sections, and MUST then take the user to their dashboard.
- **FR-012**: The system MUST save each section when the user saves it or moves to the next step, so leaving setup part way loses nothing already saved.
- **FR-012c**: The system MUST auto-save what the user types in any profile form as a draft within 3 seconds of them pausing, without running the field checks, and MUST show whether the draft is saved. Drafts MUST be restored when the user returns to that form, and MUST NOT count as profile entries (they get no permanent identifier and later features never use them) until the user saves them and they pass the field checks.
- **FR-012a**: The system MUST remember which setup step the user reached and which steps they skipped.
- **FR-012b**: Until profile setup is complete, the system MUST send the user to the profile setup page at the step they reached, with their saved answers filled in, after every sign-in. Once setup is complete, sign-ins MUST go to the dashboard.
- **FR-013**: The system MUST provide a way to open the profile from every page shown to signed-in users.
- **FR-014**: The system MUST let the user add, edit and delete entries in every section at any time after setup.
- **FR-015**: The system MUST ask for confirmation before deleting any entry, and before deleting an education entry that has transcript courses, MUST say the courses will be deleted too.
- **FR-016**: The system MUST warn the user before they leave a form whose latest changes have not been saved as a draft yet.

**Profile sections**

- **FR-017**: Each experience entry MUST have a title, an organization, a start month and year, and either an end month and year or a "current" mark, plus one or more accomplishments; an end date MUST NOT be before the start date. It MAY have a role-type label of up to 50 characters typed by the user (for example "Internship" or "Volunteer"); the system MUST store the label as entered (trimmed) and MUST NOT require it to come from a fixed list.
- **FR-018**: Each education entry MUST have a school and a degree or credential, and MAY have a field of study, start date, end or expected graduation date, GPA with its scale, and honors.
- **FR-019**: Each project entry MUST have a name and at least one accomplishment, and MAY have a role, dates, a link and the skills or tools used.
- **FR-019i**: The skills or tools used on a project MUST be links to skills in the user's Skills section. When the user enters one that is not there yet, the system MUST add it to the Skills section (following FR-019a, so a match ignoring capitalization and spaces reuses the existing skill) and link it. Renaming a skill MUST update it everywhere it is linked; removing a skill MUST first list the projects that use it and, once confirmed, remove those links.
- **FR-019a**: Each skill MUST have a name and MAY have a category; the system MUST NOT store the same skill name twice for one user, ignoring capitalization and surrounding spaces.
- **FR-019b**: Each transcript course MUST belong to one of the user's education entries and MUST have a course title and a term, and MAY have a course code, a grade and credits. A grade, when given, MUST be one of A+, A, A-, B+, B, B-, C+, C, C-, D+, D, D-, F, Pass, Fail or Withdrawn; a course with no grade MUST be shown as in progress.
- **FR-018a**: The GPA on an education entry MUST be entered by the user; the system MUST NOT calculate or change it from transcript course grades.
- **FR-019c**: The system MUST let the user add transcript courses by hand, or by uploading a transcript PDF for one education entry.
- **FR-019d**: Courses read from an upload MUST be shown to the user as an editable list and MUST be added to the profile only after the user confirms them.
- **FR-019e**: The system MUST NOT keep the uploaded file after the courses have been read, and MUST NOT keep or send to any AI service personal identifiers that appear on the transcript (name, student ID, address, date of birth).
- **FR-019f**: When an upload is not a PDF, is over the size limit, cannot be read, or takes too long to read, the system MUST tell the user why, add nothing, and leave manual entry available.

**Order of entries**

- **FR-019g**: The system MUST sort experience entries with current roles first, then by most recent end date, and education entries with in-progress schools first, then by most recent end or graduation date; users cannot reorder these two sections by hand.
- **FR-019h**: The system MUST let the user set the order of their projects and of their skills, both by dragging and with a keyboard-only alternative, and MUST keep that order. New projects and skills are added at the end.

**Traceability**

- **FR-020**: Every entry in every section (experience, education, project, skill, transcript course, and each accomplishment within an entry) MUST have a permanent identifier assigned when it is created.
- **FR-021**: Editing an entry MUST NOT change its identifier, and reordering entries MUST NOT renumber them.
- **FR-022**: The identifier of a deleted entry MUST NEVER be assigned to any other entry.
- **FR-023**: The system MUST store dates and numbers (for example dates of employment, GPA, credits) as structured values, not only as free text, so later features can check that a resume uses only facts present in the profile.

**Privacy and security**

- **FR-024**: Users MUST only be able to see, add, change and delete their own profile and entries, enforced by the data store and not only by the screens.
- **FR-025**: The system MUST treat a request for another user's entry exactly like a request for an entry that does not exist.
- **FR-026**: The system MUST NOT send contact details (email, phone, links) to any AI service; they are added to resumes directly.

### Key Entities

- **Profile**: One per user account. Holds the contact details (full name, preferred name, contact email, phone, LinkedIn, GitHub and portfolio links), whether profile setup is complete, the setup step reached and which steps were skipped.
- **Experience Entry**: A job, internship or volunteer role: title, organization, start and end dates or "current", an optional role-type label, and its accomplishments.
- **Education Entry**: A school attended: school, degree or credential, field of study, dates or expected graduation, GPA and scale, honors. Owns zero or more transcript courses.
- **Project Entry**: A personal, school or team project: name, role, dates, link, the skills it used (links to Skill entries), and its accomplishments.
- **Accomplishment**: One statement of something the user did or achieved, belonging to exactly one experience or project entry, with its own permanent identifier so a resume bullet can cite it.
- **Skill**: A named skill with an optional category. Can be linked to any number of the user's projects.
- **Transcript Course**: A course taken at one education entry's school: title, term, and optionally code, grade (letter, Pass, Fail or Withdrawn; none means in progress) and credits.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A new user can save their contact details and reach the next setup step in under 1 minute.
- **SC-002**: A user can add a complete experience entry with three accomplishments in under 3 minutes.
- **SC-003**: In testing, 100% of edits leave the entry's identifier unchanged, and 0 deleted identifiers are ever reused.
- **SC-004**: In testing, 100% of attempts to read or change another user's profile or entries fail and reveal nothing about them.
- **SC-005**: In testing, 100% of saved changes are still present after reloading the page and after signing out and back in.
- **SC-006**: 90% of test users complete contact details and at least one more section on their first attempt without help.
- **SC-007**: Every validation error names the field that needs fixing, so users can correct it without guessing.
- **SC-008**: In testing, 100% of users who leave setup part way are returned to the step they reached, with all saved answers, on their next sign-in.
- **SC-009**: For a clear, text-based sample transcript, at least 90% of courses are pre-filled correctly, and the user can review and confirm a 20-course transcript in under 3 minutes.

## Assumptions

- The contact email does not need to be verified; it is only shown on resumes. The sign-in email is managed by feature 001 and cannot be changed here.
- Phone numbers default to the United States format when no country code is given.
- Dates on entries use month and year; days are not collected.
- GPA scales offered are 4.0, 4.3, 5.0 and 10.0, since students may have studied in different systems.
- Length limits: names, titles, organizations and schools up to 200 characters; each accomplishment up to 500 characters; links up to 2,048 characters. A user can have up to 50 entries per section, 30 accomplishments per entry, 200 skills and 300 transcript courses. These are generous for a student resume and can be raised later.
- Entry location (city of a job or school) is not collected, matching the contact details; it can be added later without changing the flows.
- Resume generation, job matching, account deletion and exporting the profile are out of scope; they belong to later features.
- This feature changes feature 001's routing (001 FR-020 and its edge case "First sign-in abandoned"): a returning user goes to the dashboard only once profile setup is complete; until then they go back to profile setup. The 001 spec and its routing tests are updated to match before the routing code changes (Constitution Principle VII).
- Transcript uploads are PDF only, up to 4 MB (the hosting free tier refuses larger requests; see plan research §R4), and one transcript is read per upload. Scanned image-only PDFs may not be readable; the user can then enter courses by hand.
- Reading a transcript happens on Mahoraga's own server, with no paid or outside service (Principle II), so there is no usage limit to run out of; manual entry is always available.
- All test data is fake (Constitution Principle V), and the profile uses only free-tier services (Principle II).
