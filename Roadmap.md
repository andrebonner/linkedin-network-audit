# LinkedIn Network Audit Roadmap

See the [README](README.md) for the current workflow, privacy rules and supported files.

## To do

- [ ] Complete an accessibility and responsive-layout pass covering keyboard navigation, screen reader output, charts and mobile layouts across all views.
- [ ] Choose a reference browser and device, then measure the PRD targets of a 10-second sample import and cached search within 300 ms at the 95th percentile.
- [ ] Run the PRD usability test for importing an archive and finding a known record within two minutes.

## In progress

- [ ] **Archive compatibility.** The verified 38-file Basic export passed with zero ignored files, unreadable files or skipped rows. Continue checking filename and header variants against additional exports and use malformed and partial fixtures to confirm recovery behavior.

## Done

- [x] Read LinkedIn ZIPs locally in a Web Worker with drag-and-drop, a file picker, progress, cancellation and retry. Preview ready, duplicate and skipped rows by file before accepting a full or partial import.
- [x] Save confirmed snapshots and review marks in IndexedDB and restore them on reload. Preserve the saved archive on cancellation or save failure, carry linked marks over on replacement and support clearing local data.
- [x] Implement the audit journey with five activity categories, a configurable cutoff, an evidence panel with source references, a paginated review list, individual and bulk marks, review progress and marked-connections CSV export.
- [x] Provide 19 archive dashboard totals and monthly charts for connections, messages and applications. Drill into month and undated results. Count date-only connections in growth as aggregates.
- [x] Group timestamps with offsets by UTC, keep the written day for dates and timestamps without offsets, and include invalid dates in undated totals. Support dataset-specific search, sorting, pagination and filters.
- [x] Browse ordinary, Guide, Learning Coach and Learning role-play messages in separate views. Search text and open chronological conversations or standalone messages.
- [x] Cover the Jobs files, including split and deduplicated applications, company totals, saved job links, listing ID comparison, alerts, preferences, saved answer counts and online postings.
- [x] Add Career views for profile, profile summary, positions, projects, education, volunteering and supported causes. Add Skills & Learning views for skills, received endorsement counts, learning history and certifications.
- [x] Show given and received recommendations and let users confirm connection links. Surface confirmed recommendations and matching notes in connection review.
- [x] Add archive views for rich media, events, receipts and ad targeting. Summarize registration, mask email and phone details, show the exported WhatsApp status and retain file format and approximate word counts for private identity assets.
- [x] Verify import, search, review, replacement and clearing in local Chrome smoke checks with the full export and synthetic fixtures. Check selected mobile layouts and older snapshots. Confirm archive data stays in the browser during these workflows and private raw fields stay out of saved summaries.
