import { useEffect, useRef, useState } from "react";
import type { DragEvent } from "react";
import type { Snapshot } from "../domain/types";
import { MAX_ZIP_BYTES } from "../domain/importLimits";

const numbers = new Intl.NumberFormat();
const hasFiles = (event: DragEvent) =>
  event.dataTransfer.types.includes("Files");

export function ImportPicker({
  disabled,
  replacing,
  progress,
  onFiles,
  onCancel,
}: {
  disabled: boolean;
  replacing: boolean;
  progress: { fileName: string; message: string } | null;
  onFiles: (files: FileList) => void;
  onCancel: () => void;
}) {
  const [dragging, setDragging] = useState(false);
  const dragDepth = useRef(0);
  function clearDrag() {
    dragDepth.current = 0;
    setDragging(false);
  }
  return (
    <section
      id="archive-picker"
      className={`archive-picker${dragging && !disabled ? " is-dragging" : ""}`}
      aria-labelledby="archive-picker-title"
      onDragEnter={(event) => {
        if (!hasFiles(event)) return;
        event.preventDefault();
        dragDepth.current++;
        if (!disabled) setDragging(true);
      }}
      onDragOver={(event) => {
        if (!hasFiles(event)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = disabled ? "none" : "copy";
      }}
      onDragLeave={() => {
        if (dragDepth.current <= 1) clearDrag();
        else dragDepth.current--;
      }}
      onDrop={(event) => {
        if (!hasFiles(event)) return;
        event.preventDefault();
        clearDrag();
        if (!disabled) onFiles(event.dataTransfer.files);
      }}
    >
      <div>
        <h2 id="archive-picker-title">
          {replacing
            ? "Import a newer archive"
            : "Import your LinkedIn archive"}
        </h2>
        <p id="archive-picker-help">
          Drop your LinkedIn export ZIP here or choose a file up to{" "}
          {MAX_ZIP_BYTES / 1e6} MB.
        </p>
        <p className="archive-picker-note">
          {replacing
            ? "Preview the import before replacing your saved archive."
            : "Review what was read before saving. No account or upload is required."}
        </p>
      </div>
      <label className="archive-file">
        <span>Choose ZIP</span>
        <input
          type="file"
          accept=".zip,application/zip"
          aria-label="Import LinkedIn ZIP"
          aria-describedby="archive-picker-help"
          disabled={disabled}
          onChange={(event) => {
            const files = event.currentTarget.files;
            if (files?.length) onFiles(files);
            event.currentTarget.value = "";
          }}
        />
      </label>
      {progress && (
        <div className="archive-progress">
          <div className="archive-progress-status">
            <p role="status">
              <strong>{progress.fileName}</strong> · {progress.message}
            </p>
            <progress aria-label="Reading archive" />
          </div>
          <button type="button" onClick={onCancel}>
            Cancel import
          </button>
        </div>
      )}
    </section>
  );
}

const statuses = {
  ok: "Read",
  empty: "Empty",
  missing: "Missing",
  unreadable: "Unreadable",
  unsupported: "Ignored",
};

export function ImportReport({
  snapshot,
  replacing,
  resetsMarks,
  resetsRecommendationLinks,
  saving,
  error,
  saveLabel,
  onConfirm,
  onCancel,
}: {
  snapshot: Snapshot;
  replacing: boolean;
  resetsMarks: boolean;
  resetsRecommendationLinks: boolean;
  saving: boolean;
  error: string;
  saveLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  const counts = {
    kept: 0,
    skipped: 0,
    duplicates: 0,
    missing: 0,
    unreadable: 0,
  };
  for (const row of snapshot.report) {
    counts.kept += row.kept;
    counts.skipped += row.skipped;
    counts.duplicates += row.duplicates ?? 0;
    if (row.status === "missing" || row.status === "unreadable")
      counts[row.status]++;
  }
  const partial = counts.missing + counts.unreadable;
  return (
    <main className="app-shell">
      <section
        className="dash-panel detail import-report"
        aria-labelledby="import-report-title"
      >
        <h1 id="import-report-title" ref={heading} tabIndex={-1}>
          Review your import
        </h1>
        <p>
          {replacing
            ? "Your saved archive remains available until you confirm this replacement."
            : "These records will be saved in this browser when you confirm."}
        </p>
        <dl className="import-summary">
          <div>
            <dt>Records ready to import</dt>
            <dd>{numbers.format(counts.kept)}</dd>
          </div>
          <div>
            <dt>Duplicate rows</dt>
            <dd>{numbers.format(counts.duplicates)}</dd>
          </div>
          <div>
            <dt>Skipped rows</dt>
            <dd>{numbers.format(counts.skipped)}</dd>
          </div>
        </dl>
        {partial > 0 && (
          <p className="import-warning">
            {counts.missing} missing · {counts.unreadable} unreadable. You can
            save the records that were read.
          </p>
        )}
        <div
          className="import-table"
          tabIndex={0}
          role="region"
          aria-label="Import results by archive file"
        >
          <table>
            <caption>Results by archive file</caption>
            <thead>
              <tr>
                <th scope="col">Dataset</th>
                <th scope="col">File</th>
                <th scope="col">Status</th>
                <th scope="col">Rows</th>
                <th scope="col">Ready</th>
                <th scope="col">Duplicates</th>
                <th scope="col">Skipped</th>
                <th scope="col">Notes</th>
              </tr>
            </thead>
            <tbody>
              {snapshot.report.map((row) => (
                <tr key={row.src ?? row.dataset}>
                  <th scope="row">{row.dataset}</th>
                  <td>{row.src ?? "—"}</td>
                  <td>
                    <span className={`file-status file-status-${row.status}`}>
                      {statuses[row.status]}
                    </span>
                  </td>
                  <td>
                    {row.status === "ok" || row.status === "empty"
                      ? row.rows
                      : "—"}
                  </td>
                  <td>{row.kept}</td>
                  <td>{row.duplicates ?? 0}</td>
                  <td>{row.skipped}</td>
                  <td>
                    {row.ignoredFiles?.length ? (
                      <details>
                        <summary>
                          View ignored files (
                          {numbers.format(row.ignoredFiles.length)})
                        </summary>
                        <ul>
                          {row.ignoredFiles.map((file) => (
                            <li key={file}>{file}</li>
                          ))}
                        </ul>
                      </details>
                    ) : (
                      row.note
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {replacing && (
          <div className="replacement-note">
            <p>
              Review marks carry over wherever the LinkedIn profile URL matches
              the new archive.
            </p>
            {resetsMarks && (
              <p>
                Review marks for connections without a profile URL will be
                cleared.
              </p>
            )}
            {resetsRecommendationLinks && (
              <p>
                Recommendation links need to be confirmed again for the new
                archive.
              </p>
            )}
          </div>
        )}
        <div className="import-actions">
          <button
            className="import-primary"
            disabled={saving}
            onClick={onConfirm}
          >
            {saving ? "Saving…" : replacing ? "Replace archive" : saveLabel}
          </button>
          <button disabled={saving} onClick={onCancel}>
            Cancel
          </button>
        </div>
        {error && (
          <p className="import-warning" role="alert">
            {error}
          </p>
        )}
      </section>
    </main>
  );
}
