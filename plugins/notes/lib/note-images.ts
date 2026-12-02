/** The folder, at the top of the notes folder, that dropped images are saved in. */
export const NOTE_ASSETS_DIRECTORY = "assets";

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

/** Raster formats only: an SVG can carry script, and these render in the app. */
const IMAGE_MIME_TYPES: Record<string, string> = {
  ".avif": "image/avif",
  ".bmp": "image/bmp",
  ".gif": "image/gif",
  ".heic": "image/heic",
  ".heif": "image/heif",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".tif": "image/tiff",
  ".tiff": "image/tiff",
  ".webp": "image/webp",
};

const LOADABLE_URL = /^(?:https?:|data:image\/|blob:)/i;
const ANY_SCHEME = /^[a-z][a-z0-9+.-]*:/i;

function extensionOf(fileName: string): string {
  const base = fileName.split("/").at(-1) ?? fileName;
  const dot = base.lastIndexOf(".");
  return dot <= 0 ? "" : base.slice(dot).toLowerCase();
}

export function imageMimeType(fileName: string): string | null {
  return IMAGE_MIME_TYPES[extensionOf(fileName)] ?? null;
}

/** Readable and unique: the dropped name, then the start of the content hash. */
export function assetFileName(fileName: string, contentDigest: string): string {
  const extension = extensionOf(fileName);
  const stem = fileName.slice(0, fileName.length - extension.length);
  const slug = stem
    .normalize("NFKD")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase()
    .slice(0, 60);
  return `${slug.length > 0 ? slug : "image"}-${contentDigest.slice(0, 8)}${extension}`;
}

function directorySegments(notePath: string): string[] {
  return notePath.split("/").slice(0, -1).filter((part) => part !== "");
}

/** The link a note writes, relative to the note so other editors show it too. */
export function assetHref(notePath: string, assetFile: string): string {
  const up = directorySegments(notePath).map(() => "..");
  return [...up, NOTE_ASSETS_DIRECTORY, assetFile].join("/");
}

export function imageMarkdown(fileName: string, href: string): string {
  const extension = extensionOf(fileName);
  const alt = fileName
    .slice(0, fileName.length - extension.length)
    .replace(/[[\]\\\r\n]/g, " ")
    .trim();
  return `![${alt}](${/[\s()<>]/.test(href) ? `<${href}>` : href})`;
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * Where an image in a note lives: a URL the browser can load as is, or a
 * path inside the notes folder. Anything else, such as `../` past the
 * folder's top or a `file:` URL, is not shown.
 */
export function resolveNoteImage(
  notePath: string,
  src: string,
):
  | { kind: "url"; url: string }
  | { kind: "file"; path: string }
  | null {
  const bare = src.trim().replace(/^<|>$/g, "");
  if (LOADABLE_URL.test(bare)) return { kind: "url", url: bare };
  if (ANY_SCHEME.test(bare) || bare.startsWith("/")) return null;
  const decoded = safeDecode(bare.split(/[?#]/)[0] ?? "");
  if (imageMimeType(decoded) === null) return null;
  const parts = directorySegments(notePath);
  for (const segment of decoded.split("/")) {
    if (segment === "" || segment === ".") continue;
    if (segment !== "..") parts.push(segment);
    else if (parts.pop() === undefined) return null;
  }
  return parts.length === 0 ? null : { kind: "file", path: parts.join("/") };
}

const BASE64_CHUNK = 0x8000;

/** Chunked, because spreading megabytes of bytes into one call overflows the stack. */
export async function fileToBase64(file: Blob): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += BASE64_CHUNK) {
    binary += String.fromCharCode(
      ...bytes.subarray(offset, offset + BASE64_CHUNK),
    );
  }
  return btoa(binary);
}

export function previewUrl(baseUrl: string, filePath: string): string {
  const base = baseUrl.endsWith("/") ? baseUrl.slice(0, -1) : baseUrl;
  return `${base}/${filePath.split("/").map(encodeURIComponent).join("/")}`;
}
