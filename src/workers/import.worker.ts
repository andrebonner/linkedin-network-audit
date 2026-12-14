import { importZip } from "../parse/importZip";
import type { Snapshot } from "../domain/types";

export type ImportMessage =
  | { type: "progress"; message: string }
  | { type: "complete"; snapshot: Snapshot }
  | { type: "error"; message: string };

function send(message: ImportMessage) {
  self.postMessage(message);
}

self.onmessage = async (event: MessageEvent<File>) => {
  try {
    const snapshot = await importZip(event.data, (message) =>
      send({ type: "progress", message }),
    );
    send({ type: "complete", snapshot });
  } catch (error) {
    send({
      type: "error",
      message:
        error instanceof Error ? error.message : "Could not read the archive.",
    });
  }
};
