import { describe, expect, it } from "vitest";
import {
  assetFileName,
  assetHref,
  imageMarkdown,
  imageMimeType,
  previewUrl,
  resolveNoteImage,
} from "./note-images.js";

describe("note images", () => {
  it("accepts raster images by extension and refuses SVG", () => {
    expect(imageMimeType("Shot.PNG")).toBe("image/png");
    expect(imageMimeType("photo.heic")).toBe("image/heic");
    expect(imageMimeType("logo.svg")).toBeNull();
    expect(imageMimeType("png")).toBeNull();
  });

  it("names a stored image after the dropped file and its content", () => {
    expect(assetFileName("Screen Shot 2026-10-29 at 9.41.png", "abcdef0123")).toBe(
      "screen-shot-2026-10-29-at-9-41-abcdef01.png",
    );
    expect(assetFileName("😀.jpg", "1234567890")).toBe("image-12345678.jpg");
  });

  it("links the image relative to the note so other editors show it", () => {
    expect(assetHref("plan.md", "a.png")).toBe("assets/a.png");
    expect(assetHref("work/q4/plan.md", "a.png")).toBe("../../assets/a.png");
    expect(imageMarkdown("Whiteboard [v2].png", "../assets/a.png")).toBe(
      "![Whiteboard  v2](../assets/a.png)",
    );
    expect(imageMarkdown("a.png", "my assets/a.png")).toBe(
      "![a](<my assets/a.png>)",
    );
  });

  it("finds an image inside the notes folder from the note's own folder", () => {
    expect(resolveNoteImage("work/plan.md", "../assets/a.png")).toEqual({
      kind: "file",
      path: "assets/a.png",
    });
    expect(resolveNoteImage("work/plan.md", "<pics/my%20shot.png>")).toEqual({
      kind: "file",
      path: "work/pics/my shot.png",
    });
    expect(resolveNoteImage("plan.md", "./a.png?raw")).toEqual({
      kind: "file",
      path: "a.png",
    });
  });

  it("passes web images through and refuses paths that leave the folder", () => {
    expect(resolveNoteImage("plan.md", "https://host/a.png")).toEqual({
      kind: "url",
      url: "https://host/a.png",
    });
    expect(resolveNoteImage("work/plan.md", "../../a.png")).toBeNull();
    expect(resolveNoteImage("plan.md", "/etc/a.png")).toBeNull();
    expect(resolveNoteImage("plan.md", "file:///a.png")).toBeNull();
    expect(resolveNoteImage("plan.md", "javascript:alert(1)")).toBeNull();
    expect(resolveNoteImage("plan.md", "notes.md")).toBeNull();
  });

  it("builds a preview URL with each path part encoded", () => {
    expect(previewUrl("/api/v1/file-previews/x/", "work/my shot#1.png")).toBe(
      "/api/v1/file-previews/x/work/my%20shot%231.png",
    );
  });
});
