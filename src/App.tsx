import { useEffect, useRef, useState } from "react";
import type { Mark, Snapshot } from "./domain/types";
import {
  clearAll,
  loadMarks,
  loadSnapshot,
  saveMarks,
  saveRecommendationLink,
  saveSnapshot,
} from "./storage/db";
import { MAX_ZIP_BYTES } from "./domain/importLimits";
import type { ImportMessage } from "./workers/import.worker";
import { ImportPicker, ImportReport } from "./components/ArchiveImport";
import CareerHistory from "./components/CareerHistory";
import Dashboard from "./components/Dashboard";
import NetworkAudit from "./components/NetworkAudit";
import Recommendations from "./components/Recommendations";
import SkillsLearning from "./components/SkillsLearning";

const views = {
  audit: "Network audit",
  dashboard: "Archive dashboard",
  jobs: "Jobs",
  career: "Career",
  skills: "Skills & Learning",
  recommendations: "Recommendations",
} as const;
type View = keyof typeof views;
const saveLabels: Record<View, string> = {
  audit: "Save and open audit",
  dashboard: "Save and open dashboard",
  jobs: "Save and open Jobs",
  career: "Save and open Career",
  skills: "Save and open Skills & Learning",
  recommendations: "Save and open recommendations",
};

function initialView(snapshot: Snapshot): View {
  if (snapshot.people.length) return "audit";
  const hasGrowth =
    Object.keys(snapshot.dateOnlyConnectionsByMonth ?? {}).length > 0;
  const { archive, jobs } = snapshot;
  if (
    hasGrowth ||
    archive?.messages.length ||
    archive?.guideMessages?.length ||
    archive?.learningCoachMessages?.length ||
    archive?.learningRolePlayMessages?.length ||
    archive?.invitations.length ||
    archive?.companyFollows.length ||
    archive?.richMedia?.length ||
    archive?.events?.length ||
    archive?.receipts?.length ||
    archive?.adTargeting?.length ||
    archive?.registration?.length ||
    archive?.emailAddresses?.length ||
    archive?.phoneNumbers?.length ||
    archive?.whatsAppPhoneNumbers?.length ||
    archive?.privateIdentityAssets?.length ||
    archive?.notes?.length
  )
    return "dashboard";
  if (
    archive?.applications.length ||
    archive?.savedJobs.length ||
    jobs?.preferences.length ||
    jobs?.postings.length ||
    jobs?.alerts?.length ||
    jobs?.savedAnswers?.questions
  )
    return "jobs";
  const hasSkillsLearning = Object.values(
    snapshot.skillsAndLearning ?? {},
  ).some((rows) => rows.length > 0);
  if (hasSkillsLearning) return "skills";
  if (
    snapshot.positions?.length ||
    snapshot.projects?.length ||
    snapshot.education?.length ||
    snapshot.volunteering?.length ||
    snapshot.causes?.length ||
    snapshot.profile?.length ||
    snapshot.profileSummaries?.length
  )
    return "career";
  return snapshot.recommendations?.length ? "recommendations" : "dashboard";
}

export default function App() {
  const [snap, setSnap] = useState<Snapshot | null>(null),
    [pend, setPend] = useState<Snapshot | null>(null),
    [marks, setMarks] = useState<Record<string, Mark>>({});
  const [view, setView] = useState<View>("audit");
  const [showImport, setShowImport] = useState(false);
  const [msg, setMsg] = useState("");
  const [notice, setNotice] = useState("");
  const [savingReview, setSavingReview] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [loading, setLoading] = useState(true);
  const pageHeading = useRef<HTMLHeadingElement>(null);
  const focusAfterReport = useRef(false);
  useEffect(() => {
    Promise.all([loadSnapshot(), loadMarks()])
      .then(([snapshot, savedMarks]) => {
        setSnap(snapshot ?? null);
        setMarks(savedMarks);
        if (snapshot) setView(initialView(snapshot));
      })
      .catch(() => setMsg("Could not read the stored archive or review marks."))
      .finally(() => setLoading(false));
  }, []);
  const [progress, setProgress] = useState<{
    fileName: string;
    message: string;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const workerRef = useRef<Worker | null>(null);
  const importing = progress !== null;
  const busy = loading || importing || savingReview || clearing;
  useEffect(() => () => workerRef.current?.terminate(), []);
  useEffect(() => {
    if (!pend && focusAfterReport.current) {
      pageHeading.current?.focus();
      focusAfterReport.current = false;
    }
  }, [pend]);

  function pick(files: FileList) {
    if (workerRef.current || loading || savingReview || clearing) return;
    setNotice("");
    if (files.length !== 1) {
      setMsg("Choose one LinkedIn export ZIP at a time.");
      return;
    }
    const file = files[0];
    if (!/\.zip$/i.test(file.name) || !file.size) {
      setMsg("Choose a non-empty LinkedIn export ZIP (.zip).");
      return;
    }
    if (file.size > MAX_ZIP_BYTES) {
      setMsg(
        "This ZIP exceeds the 200 MB limit. Choose a smaller LinkedIn export ZIP.",
      );
      return;
    }
    setMsg("");
    setProgress({ fileName: file.name, message: "Opening ZIP…" });
    try {
      const worker = new Worker(
        new URL("./workers/import.worker.ts", import.meta.url),
        { type: "module" },
      );
      workerRef.current = worker;
      function finish(error: string, snapshot?: Snapshot) {
        if (workerRef.current !== worker) return;
        worker.terminate();
        workerRef.current = null;
        setProgress(null);
        setMsg(error);
        if (snapshot) setPend(snapshot);
      }
      worker.onmessage = ({ data }: MessageEvent<ImportMessage>) => {
        if (workerRef.current !== worker) return;
        switch (data.type) {
          case "progress":
            setProgress({ fileName: file.name, message: data.message });
            break;
          case "complete":
            finish("", data.snapshot);
            break;
          case "error":
            finish(data.message);
            break;
        }
      };
      worker.onerror = (event) => {
        event.preventDefault();
        finish(
          "Could not start the ZIP importer. Reload the page and try again.",
        );
      };
      worker.onmessageerror = () =>
        finish(
          "Could not read the import result. Try selecting the ZIP again.",
        );
      worker.postMessage(file);
    } catch {
      workerRef.current?.terminate();
      workerRef.current = null;
      setProgress(null);
      setMsg(
        "Could not start the ZIP importer. Reload the page and try again.",
      );
    }
  }

  function cancelImport() {
    workerRef.current?.terminate();
    workerRef.current = null;
    setProgress(null);
  }
  async function confirm() {
    if (!pend || saving) return;
    setSaving(true);
    setMsg("");
    try {
      await saveSnapshot(pend);
      setSnap(pend);
      setMarks((previous) =>
        Object.fromEntries(
          Object.entries(previous).filter(
            ([key]) => !key.startsWith("unlinked:"),
          ),
        ),
      );
      setView(initialView(pend));
      setShowImport(false);
      focusAfterReport.current = true;
      setPend(null);
    } catch {
      setMsg(
        snap
          ? "Could not replace the archive. Your previous archive and review marks are still saved."
          : "Could not save the archive in this browser. Try saving again.",
      );
    } finally {
      setSaving(false);
    }
  }
  async function mark(keys: string[], value: Mark | "") {
    if (busy) return false;
    setSavingReview(true);
    setMsg("");
    const next = { ...marks };
    for (const key of keys) {
      if (value) next[key] = value;
      else delete next[key];
    }
    try {
      await saveMarks(next);
      setMarks(next);
      return true;
    } catch {
      setMsg(
        "Could not save your changes. Your previous review marks are still saved.",
      );
      return false;
    } finally {
      setSavingReview(false);
    }
  }
  async function linkRecommendation(key: string, profile: string | null) {
    if (!snap || busy) return;
    setSavingReview(true);
    setMsg("");
    try {
      const recommendations = await saveRecommendationLink(
        snap.importedAt,
        key,
        profile,
      );
      setSnap((current) =>
        current?.importedAt === snap.importedAt
          ? { ...current, recommendations }
          : current,
      );
    } catch {
      setMsg("Could not save the recommendation link. Try again.");
    } finally {
      setSavingReview(false);
    }
  }
  return (
    <>
      {pend && (
        <ImportReport
          snapshot={pend}
          replacing={!!snap}
          resetsMarks={
            !!snap &&
            Object.keys(marks).some((key) => key.startsWith("unlinked:"))
          }
          resetsRecommendationLinks={
            snap?.recommendations?.some(
              ({ linkedProfile }) => !!linkedProfile,
            ) ?? false
          }
          saving={saving}
          error={msg}
          saveLabel={saveLabels[initialView(pend)]}
          onConfirm={confirm}
          onCancel={() => {
            focusAfterReport.current = true;
            setPend(null);
            setMsg("");
          }}
        />
      )}
      <main className="app-shell" hidden={!!pend}>
        <header className="app-header">
          <div>
            <h1 ref={pageHeading} tabIndex={-1}>
              LinkedIn Network Audit
            </h1>
            <p>Your archive is processed and saved in this browser.</p>
          </div>
          {snap && (
            <div className="archive-actions">
              <button
                aria-expanded={showImport}
                aria-controls="archive-picker"
                disabled={busy}
                onClick={() => setShowImport(!showImport)}
              >
                {showImport ? "Hide importer" : "Replace archive"}
              </button>
              <button
                className="clear-data"
                disabled={busy}
                onClick={async () => {
                  if (!confirmClear()) return;
                  setClearing(true);
                  setMsg("");
                  try {
                    await clearAll();
                    setSnap(null);
                    setMarks({});
                    setShowImport(false);
                    setView("audit");
                    setNotice(
                      "The saved archive, evidence, and review marks were cleared from this browser.",
                    );
                    pageHeading.current?.focus();
                  } catch {
                    setMsg("Could not clear the stored archive.");
                  } finally {
                    setClearing(false);
                  }
                }}
              >
                {clearing ? "Clearing…" : "Clear all data"}
              </button>
            </div>
          )}
        </header>
        {loading && (
          <p className="app-feedback" role="status">
            Checking for a saved archive…
          </p>
        )}
        {notice && (
          <p className="app-feedback" role="status">
            {notice}
          </p>
        )}
        {msg && !pend && (
          <p className="app-feedback import-warning" role="alert">
            {msg}
          </p>
        )}
        {!loading && (
          <div
            className={snap ? "replacement-import" : "import-landing"}
            hidden={!!snap && !showImport}
          >
            <ImportPicker
              disabled={busy}
              replacing={!!snap}
              progress={progress}
              onFiles={pick}
              onCancel={cancelImport}
            />
            {!snap && (
              <section
                className="dash-panel export-guide"
                aria-labelledby="request-export-title"
              >
                <h2 id="request-export-title">Need your LinkedIn export?</h2>
                <ol>
                  <li>
                    On LinkedIn, open <strong>Settings &amp; Privacy</strong>,
                    then <strong>Data privacy</strong>.
                  </li>
                  <li>
                    Open <strong>Get a copy of your data</strong> and request
                    the larger data archive.
                  </li>
                  <li>
                    Download the ZIP from LinkedIn’s email and import it here.
                  </li>
                </ol>
                <a
                  href="https://www.linkedin.com/psettings/member-data"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open LinkedIn data settings <span aria-hidden="true">↗</span>
                </a>
              </section>
            )}
          </div>
        )}
        {snap && (
          <nav className="app-nav" aria-label="Archive views">
            {(Object.keys(views) as View[]).map((key) => (
              <button
                key={key}
                aria-pressed={view === key}
                onClick={() => setView(key)}
              >
                {views[key]}
              </button>
            ))}
          </nav>
        )}
        {snap && view === "dashboard" && (
          <Dashboard key={snap.importedAt} snapshot={snap} />
        )}
        {snap && view === "jobs" && (
          <Dashboard key={`jobs:${snap.importedAt}`} snapshot={snap} jobsOnly />
        )}
        {snap && view === "career" && (
          <CareerHistory key={snap.importedAt} snapshot={snap} />
        )}
        {snap && view === "audit" && (
          <NetworkAudit
            key={snap.importedAt}
            snapshot={snap}
            marks={marks}
            disabled={busy}
            onMark={mark}
          />
        )}
        {snap && view === "skills" && (
          <SkillsLearning key={snap.importedAt} snapshot={snap} />
        )}
        {snap && view === "recommendations" && (
          <Recommendations
            key={snap.importedAt}
            snapshot={snap}
            disabled={busy}
            onLink={linkRecommendation}
          />
        )}
      </main>
    </>
  );
}
const confirmClear = () =>
  window.confirm(
    "Clear the saved archive, evidence, and all review marks from this browser?",
  );
