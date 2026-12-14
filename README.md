# LinkedIn Network Audit

Review your LinkedIn connections and browse the data in your export. A Web Worker reads the ZIP in your browser. Confirming the import saves a snapshot of the mapped fields in IndexedDB.

## Run locally

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. Run `npm run typecheck` to check TypeScript or `npm run build` to type-check and produce the production site in `dist/`.

## Import and review

1. **Choose an archive.** Follow **Need your LinkedIn export?** on the landing page to request and download your ZIP. Drop it on the importer or select **Choose ZIP**. The importer accepts one ZIP at a time, up to 200 MB compressed, 600 MB uncompressed and 500 entries. It rejects unsafe paths and nested archives.
2. **Check the report.** **Review your import** shows records ready to save, duplicates and skipped rows, with a result for each file. **Empty** means there are no data rows. **Missing** means an expected file is absent. **Unreadable** means the file could not be parsed or lacked required headers. **Ignored** lists unsupported entries. You can save a partial archive when it contains usable records.
3. **Calibrate the audit.** With saved connections, the app opens **Network audit**. Use **Recent activity window** to set a cutoff from 1 to 20 years before the import date. It starts at 3 years. Open a connection's evidence to check dates, source files and row numbers.
4. **Review people.** Start with **Never engaged**, then **Endorsement only** and **Stale**. Search, sort or filter the paginated list. Mark people **Keep**, **Review** or **Remove** individually or in bulk. Check your progress and use **View marked** to revisit your decisions.
5. **Export your decisions.** **Export marked CSV** downloads `review-list.csv` with each marked connection's name, company, title, latest evidence date and mark. Use the CSV or the saved review list to remove connections manually in LinkedIn.
6. **Replace or clear your archive.** **Replace archive** previews the new import before saving. Review marks carry over when the profile URL matches. Unlinked marks and confirmed recommendation links reset on replacement. **Clear all data** removes the saved snapshot, evidence and marks from this browser after confirmation.

### How the audit classifies connections

The audit uses connection dates and dated activity from messages, invitations and endorsements. It matches evidence by normalized LinkedIn profile URL and estimates the archive owner from the most frequent message sender. Read each category in the context of the available export and check **Evidence gaps** when an evidence source is unavailable.

| Category | Rule |
| --- | --- |
| Never engaged | No matched messages, invitations or endorsements and no recent connection date |
| Endorsement only | Older endorsement evidence with no matched messages or invitations |
| Stale | Matched messages or invitations with the latest evidence before the cutoff |
| Recently active | Connection date or matched activity on or after the cutoff |
| Unlinked | The connection has no usable LinkedIn profile URL for matching |

Date-only connection rows contribute to monthly growth as aggregate counts. The audit table counts named connection records.

## Browse the archive

| View | What you can inspect |
| --- | --- |
| **Archive dashboard** | Open a dataset from its total. Use monthly charts for connections, messages and applications, then browse the matching records. Record lists support search, sorting and filters such as month, direction, company or title where applicable. Open message threads, inspect notes and media, and view events and receipt totals by currency. Guide, Learning Coach and Learning role-play messages have their own views. Account summaries cover ad targeting, registration, email, phone, WhatsApp phone numbers and private identity assets. |
| **Jobs** | Browse applications and saved jobs, compare saved listings with application history by LinkedIn job ID, and review alerts, preferences, saved answer counts and your online job postings. |
| **Career** | View profile and profile summary, positions, projects, education, volunteering and supported causes. |
| **Skills & Learning** | Browse skills and received endorsement counts by skill, learning history and certifications. Given and received endorsements also supply audit evidence. |
| **Recommendations** | Browse received and given recommendations. Review suggested connections by exact name and confirm the correct profile to show the recommendation in that connection's review. |

For a partial archive, the app opens a view based on the records it found. Reimport an older snapshot to populate datasets added since it was saved.

## Supported export files

The verified Basic export contained **38 CSV files**. The importer recognized all 38, reporting 33 as **Read**, five as **Empty**, zero as **Unreadable** and zero skipped rows. The empty files were `guide_messages.csv`, `learning_coach_messages.csv`, `learning_role_play_messages.csv`, `Profile Summary.csv` and `Notes.csv`.

| Data | Files in the verified export |
| --- | --- |
| Connections and activity | `Connections.csv`, `messages.csv`, `Invitations.csv`, `Company Follows.csv`, `Notes.csv` |
| Guide and learning messages | `guide_messages.csv`, `learning_coach_messages.csv`, `learning_role_play_messages.csv` |
| Jobs | `Jobs/Job Applications.csv`, `Jobs/Job Applications_1.csv`, `Jobs/Saved Jobs.csv`, `Jobs/Job Seeker Preferences.csv`, `Jobs/Job Applicant Saved Answers.csv`, `Jobs/Online Job Postings.csv`, `SavedJobAlerts.csv` |
| Career | `Profile.csv`, `Profile Summary.csv`, `Positions.csv`, `Projects.csv`, `Education.csv`, `Volunteering.csv`, `Causes You Care About.csv` |
| Skills and learning | `Skills.csv`, `Endorsement_Received_Info.csv`, `Endorsement_Given_Info.csv`, `Learning.csv`, `Certifications.csv` |
| Recommendations | `Recommendations_Received.csv`, `Recommendations_Given.csv` |
| Media, events and receipts | `Rich_Media.csv`, `Events.csv`, `Receipts_v2.csv` |
| Account and identity | `Ad_Targeting.csv`, `Registration.csv`, `Email Addresses.csv`, `PhoneNumbers.csv`, `Whatsapp Phone Numbers.csv`, `Private_identity_asset.csv` |

## Local data and privacy

- Import, search and review run in the browser. The snapshot is saved when you confirm the import. Review marks and recommendation links are saved as you update them. Opening an external profile, job or media link visits its destination.
- Email addresses retain the domain, primary and confirmed status, and the update date. Phone and WhatsApp entries retain a masked number, extension presence and the status or type supplied by the file. Numbers with more than four digits show their last four.
- Saved application answers contribute question and answered-question counts. Private identity assets contribute the format inferred from the filename, an approximate count of extracted words and the CSV row reference. Original asset filenames, extracted text and answer contents stay in the ZIP.

## Project layout

The UI uses React, TypeScript and Vite.

| Path | Responsibility |
| --- | --- |
| [`src/App.tsx`](src/App.tsx) and [`src/components/`](src/components/) | Import workflow, navigation, audit and archive views |
| [`src/parse/`](src/parse/) and [`src/workers/`](src/workers/) | ZIP and CSV import, field mapping and progress |
| [`src/domain/`](src/domain/) | Snapshot types, normalization, audit rules and calculations |
| [`src/storage/`](src/storage/) | IndexedDB snapshot and review state |

See the [roadmap](Roadmap.md) for completed milestones and open verification work.
