import type { ReportRow, SavedJobAlert } from "../domain/types";

const numbers = new Intl.NumberFormat();

export default function SavedJobAlerts({
  alerts,
  status,
}: {
  alerts: SavedJobAlert[] | undefined;
  status?: ReportRow["status"];
}) {
  const count = alerts?.length ?? 0;
  const daily =
    alerts?.filter(({ frequency }) => frequency === "Daily").length ?? 0;
  const remote =
    alerts?.filter(({ workplaceTypes }) => workplaceTypes.includes("Remote"))
      .length ?? 0;
  const locations = new Set(alerts?.flatMap(({ locationIds }) => locationIds))
    .size;
  const emptyMessage = !alerts
    ? "Reimport your LinkedIn ZIP to include saved job alerts."
    : status === "missing"
      ? "The ZIP did not include SavedJobAlerts.csv."
      : status === "unreadable"
        ? "SavedJobAlerts.csv could not be read."
        : status === "empty"
          ? "SavedJobAlerts.csv contained headers only."
          : "No readable alert settings in this snapshot.";

  return (
    <section
      className="dash-panel detail"
      aria-labelledby="saved-job-alerts-title"
    >
      <h3 id="saved-job-alerts-title">Saved job alerts</h3>
      {alerts?.length ? (
        <>
          <dl className="import-summary job-alert-summary">
            <div>
              <dt>Alerts</dt>
              <dd>{numbers.format(count)}</dd>
            </div>
            <div>
              <dt>Daily alerts</dt>
              <dd>{numbers.format(daily)}</dd>
            </div>
            <div>
              <dt>Include remote</dt>
              <dd>{numbers.format(remote)}</dd>
            </div>
            <div>
              <dt>Distinct location IDs</dt>
              <dd>{numbers.format(locations)}</dd>
            </div>
          </dl>
          {locations > 0 && (
            <p className="dash-subtitle">
              Locations are shown as the LinkedIn IDs supplied in the export.
            </p>
          )}
          <ul className="dash-records job-records">
            {alerts.map((alert) => {
              const filters = [
                ["Delivery channels", alert.channels],
                ["Workplace types", alert.workplaceTypes],
                ["Job types", alert.employmentTypes],
                ["Experience levels", alert.experienceLevels],
                ["Location IDs", alert.locationIds],
              ] as const;
              return (
                <li key={alert.row}>
                  <div className="record-heading">
                    <h4>
                      {alert.keywords || "Alert without exported keywords"}
                    </h4>
                    {alert.frequency && (
                      <span className="file-status">{alert.frequency}</span>
                    )}
                  </div>
                  <dl className="connection-fields">
                    {filters
                      .filter(([, values]) => values.length)
                      .map(([label, values]) => (
                        <div key={label}>
                          <dt>{label}</dt>
                          <dd>{values.join(", ")}</dd>
                        </div>
                      ))}
                    {alert.smartExpansion !== null && (
                      <div>
                        <dt>Smart expansion</dt>
                        <dd>{alert.smartExpansion ? "On" : "Off"}</dd>
                      </div>
                    )}
                  </dl>
                  <p className="audit-role">
                    {alert.src}, line {alert.row}
                  </p>
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <p className="dash-notice">{emptyMessage}</p>
      )}
    </section>
  );
}
