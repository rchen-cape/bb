import type { Extension, Text } from "@codemirror/state";
import { ViewPlugin, type EditorView, type ViewUpdate } from "@codemirror/view";

export interface ImageDropOptions {
  readonly accepts: (file: File) => boolean;
  readonly store: (file: File) => Promise<string>;
  readonly onError: (error: unknown, file: File) => void;
}

interface PendingInsert {
  pos: number;
}

const claimed = new WeakSet<Event>();

export function claimedByEditor(event: Event): boolean {
  return claimed.has(event);
}

export function droppedImages(
  transfer: DataTransfer | null,
  accepts: (file: File) => boolean,
): File[] {
  if (transfer === null) return [];
  return Array.from(transfer.files).filter(accepts);
}

export function carriesFiles(transfer: DataTransfer | null): boolean {
  return Array.from(transfer?.types ?? []).includes("Files");
}

export function imageBlock(doc: Text, pos: number, markdown: string): string {
  const before =
    pos > 0 && doc.sliceString(pos - 1, pos) !== "\n" ? "\n" : "";
  const after =
    pos < doc.length && doc.sliceString(pos, pos + 1) === "\n" ? "" : "\n";
  return `${before}${markdown}${after}`;
}

export function imageDrop(options: ImageDropOptions): Extension {
  return ViewPlugin.fromClass(
    class {
      readonly pending = new Set<PendingInsert>();

      constructor(readonly view: EditorView) {}

      update(update: ViewUpdate): void {
        if (!update.docChanged) return;
        for (const entry of this.pending) {
          entry.pos = update.changes.mapPos(entry.pos, 1);
        }
      }

      async insert(
        files: readonly File[],
        pos: number,
        moveCursor: boolean,
      ): Promise<void> {
        const entry: PendingInsert = { pos };
        this.pending.add(entry);
        try {
          for (const file of files) {
            let markdown: string;
            try {
              markdown = await options.store(file);
            } catch (error) {
              options.onError(error, file);
              continue;
            }
            const at = Math.min(entry.pos, this.view.state.doc.length);
            const insert = imageBlock(this.view.state.doc, at, markdown);
            const end = at + insert.length;
            this.view.dispatch({
              changes: { from: at, insert },
              ...(moveCursor ? { selection: { anchor: end } } : {}),
              userEvent: "input.drop",
            });
            entry.pos = end;
          }
        } finally {
          this.pending.delete(entry);
        }
      }
    },
    {
      eventHandlers: {
        dragover(event) {
          if (carriesFiles(event.dataTransfer)) event.preventDefault();
          return false;
        },
        drop(event, view) {
          const files = droppedImages(event.dataTransfer, options.accepts);
          if (files.length === 0) return false;
          claimed.add(event);
          event.preventDefault();
          const pos =
            view.posAtCoords({ x: event.clientX, y: event.clientY }) ??
            view.state.selection.main.head;
          void this.insert(files, pos, false);
          return true;
        },
        paste(event, view) {
          const files = droppedImages(event.clipboardData, options.accepts);
          if (files.length === 0) return false;
          event.preventDefault();
          const { from, to } = view.state.selection.main;
          if (from !== to) {
            view.dispatch({ changes: { from, to }, userEvent: "delete.cut" });
          }
          void this.insert(files, from, true);
          return true;
        },
      },
    },
  );
}
