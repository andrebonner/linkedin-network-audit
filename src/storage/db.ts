import {
  recommendationCandidates,
  recommendationKey,
} from "../domain/recommendations";
import type { Mark, Recommendation, Snapshot } from "../domain/types";
function omitIgnoredPaths(snapshot: Snapshot): Snapshot {
  return {
    ...snapshot,
    report: snapshot.report.map((row) => {
      if (!row.ignoredFiles) return row;
      const { ignoredFiles, ...summary } = row;
      return { ...summary, note: `${ignoredFiles.length} file(s) ignored.` };
    }),
  };
}

const open = () =>
  new Promise<IDBDatabase>((res, rej) => {
    const o = indexedDB.open("network-audit", 2);
    o.onupgradeneeded = (event) => {
      if (event.oldVersion === 0) {
        o.result.createObjectStore("k");
        return;
      }
      const store = o.transaction!.objectStore("k");
      const request = store.get("snap");
      request.onsuccess = () => {
        const snapshot = request.result as Snapshot | undefined;
        if (snapshot?.report.some((row) => row.ignoredFiles)) {
          store.put(omitIgnoredPaths(snapshot), "snap");
        }
      };
    };
    o.onsuccess = () => res(o.result);
    o.onerror = () => rej(o.error);
  });
async function run<T>(
  mode: IDBTransactionMode,
  f: (s: IDBObjectStore) => IDBRequest | void,
): Promise<T | undefined> {
  const db = await open();
  return new Promise((res, rej) => {
    let tx: IDBTransaction;
    try {
      tx = db.transaction("k", mode);
    } catch (error) {
      db.close();
      rej(error);
      return;
    }

    let request: IDBRequest | void;
    tx.oncomplete = () => {
      db.close();
      res(request ? (request.result as T) : undefined);
    };
    tx.onabort = () => {
      db.close();
      rej(tx.error ?? new Error("Storage transaction was aborted."));
    };
    try {
      request = f(tx.objectStore("k"));
    } catch (error) {
      tx.abort();
      rej(error);
    }
  });
}
export const loadSnapshot = () =>
  run<Snapshot>("readonly", (s) => s.get("snap"));
export const saveSnapshot = (snapshot: Snapshot) =>
  run("readwrite", (store) => {
    store.put(omitIgnoredPaths(snapshot), "snap");
    const request = store.get("marks");
    request.onsuccess = () => {
      const marks = request.result as Record<string, Mark> | undefined;
      if (!marks) return;
      // Unlinked marks use CSV row numbers, which can identify different people after replacement.
      const linked = Object.fromEntries(
        Object.entries(marks).filter(([key]) => !key.startsWith("unlinked:")),
      );
      store.put(linked, "marks");
    };
  });
export const loadMarks = async () =>
  (await run<Record<string, Mark>>("readonly", (s) => s.get("marks"))) ?? {};
export const saveMarks = (v: Record<string, Mark>) =>
  run("readwrite", (s) => s.put(v, "marks"));

export async function saveRecommendationLink(
  importedAt: string,
  key: string,
  profile: string | null,
) {
  let recommendations: Recommendation[] | undefined;
  await run("readwrite", (store) => {
    const request = store.get("snap");
    request.onsuccess = () => {
      const snapshot = request.result as Snapshot | undefined;
      if (snapshot?.importedAt !== importedAt || !snapshot.recommendations)
        return;
      const record = snapshot.recommendations.find(
        (item) => recommendationKey(item) === key,
      );
      if (
        !record ||
        (profile !== null &&
          !recommendationCandidates(record, snapshot.people).some(
            ({ key }) => key === profile,
          ))
      )
        return;
      recommendations = snapshot.recommendations.map((item) =>
        item === record
          ? { ...item, linkedProfile: profile ?? undefined }
          : item,
      );
      store.put({ ...snapshot, recommendations }, "snap");
    };
  });
  if (!recommendations)
    throw new Error(
      "This recommendation or connection is unavailable in the saved archive.",
    );
  return recommendations;
}

export const clearAll = () => run("readwrite", (s) => s.clear());
