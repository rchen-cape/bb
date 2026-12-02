// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { EditorState, Text } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import {
  claimedByEditor,
  imageBlock,
  imageDrop,
  type ImageDropOptions,
} from "./image-drop.js";
import { installDomPolyfills } from "./test-dom.js";

installDomPolyfills();

const views: EditorView[] = [];

function mount(doc: string, store: ImageDropOptions["store"]) {
  const onError = vi.fn<ImageDropOptions["onError"]>();
  const parent = document.createElement("div");
  document.body.append(parent);
  const view = new EditorView({
    parent,
    state: EditorState.create({
      doc,
      extensions: imageDrop({
        accepts: (file) => file.name.endsWith(".png"),
        store,
        onError,
      }),
    }),
  });
  views.push(view);
  return { view, onError };
}

function transfer(files: File[]): DataTransfer {
  return {
    files,
    types: files.length > 0 ? ["Files"] : [],
    getData: () => "",
  } as unknown as DataTransfer;
}

function fire(
  view: EditorView,
  type: "drop" | "paste",
  files: File[],
): Event {
  const event = new Event(type, { bubbles: true, cancelable: true });
  const key = type === "drop" ? "dataTransfer" : "clipboardData";
  Object.defineProperty(event, key, { value: transfer(files) });
  view.contentDOM.dispatchEvent(event);
  return event;
}

function png(name: string): File {
  return new File(["png"], name, { type: "image/png" });
}

function deferred() {
  let resolve: (value: string) => void = () => {};
  const promise = new Promise<string>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

afterEach(() => {
  for (const view of views.splice(0)) {
    view.destroy();
    view.dom.parentElement?.remove();
  }
});

describe("imageBlock", () => {
  it("puts the image on its own line wherever it lands", () => {
    const doc = Text.of(["one two", "three"]);
    expect(imageBlock(doc, 3, "![a](x.png)")).toBe("\n![a](x.png)\n");
    expect(imageBlock(doc, 0, "![a](x.png)")).toBe("![a](x.png)\n");
    expect(imageBlock(doc, 7, "![a](x.png)")).toBe("\n![a](x.png)");
    expect(imageBlock(doc, doc.length, "![a](x.png)")).toBe(
      "\n![a](x.png)\n",
    );
  });
});

describe("imageDrop", () => {
  it("inserts a dropped image where it was dropped, after edits made while it uploads", async () => {
    const upload = deferred();
    const { view } = mount("first\nsecond\n", () => upload.promise);
    vi.spyOn(view, "posAtCoords").mockReturnValue(6);
    const event = fire(view, "drop", [png("shot.png")]);
    expect(event.defaultPrevented).toBe(true);
    expect(claimedByEditor(event)).toBe(true);
    view.dispatch({ changes: { from: 0, insert: "zero\n" } });
    upload.resolve("![shot](assets/shot.png)");
    await vi.waitFor(() =>
      expect(view.state.doc.toString()).toBe(
        "zero\nfirst\n![shot](assets/shot.png)\nsecond\n",
      ),
    );
  });

  it("leaves a drop with no images to the page around the editor", () => {
    const store = vi.fn<ImageDropOptions["store"]>();
    const { view } = mount("text\n", store);
    const event = fire(view, "drop", []);
    expect(claimedByEditor(event)).toBe(false);
    expect(store).not.toHaveBeenCalled();
  });

  it("replaces the selection with pasted images in order and moves the cursor past them", async () => {
    const { view } = mount("keep REPLACE keep\n", async (file) => `![](${file.name})`);
    view.dispatch({ selection: { anchor: 5, head: 12 } });
    fire(view, "paste", [png("a.png"), png("b.png")]);
    await vi.waitFor(() =>
      expect(view.state.doc.toString()).toBe(
        "keep \n![](a.png)\n![](b.png)\n keep\n",
      ),
    );
    expect(view.state.selection.main.head).toBe(
      view.state.doc.toString().indexOf(" keep"),
    );
  });

  it("reports a failed upload and still adds the rest", async () => {
    const { view, onError } = mount("", async (file) => {
      if (file.name === "bad.png") throw new Error("too big");
      return `![](${file.name})`;
    });
    fire(view, "paste", [png("bad.png"), png("good.png")]);
    await vi.waitFor(() =>
      expect(view.state.doc.toString()).toBe("![](good.png)\n"),
    );
    expect(onError).toHaveBeenCalledWith(
      expect.objectContaining({ message: "too big" }),
      expect.objectContaining({ name: "bad.png" }),
    );
  });
});
