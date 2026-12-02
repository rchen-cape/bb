import type {
  Completion,
  CompletionContext,
  CompletionResult,
  CompletionSource,
} from "@codemirror/autocomplete";
import { isInsideCode } from "./live-preview/index.js";
import {
  PR_BOARD_PANEL,
  PR_BOARD_PLUGIN_ID,
  type PullLink,
} from "./pr-links.js";

const REFRESH_INTERVAL_MS = 2_000;

const MENU_LIMIT = 20;

const AT_QUERY = /(?:^|\s)@([\w#./-]*)$/;

export interface PullLinksSource {
  call(
    method: "pullLinks",
    input: Record<string, never>,
  ): Promise<{ pulls: PullLink[] }>;
}

export interface BoardNavigate {
  openUrl(url: string): boolean;
  experimental_toOtherPluginPanel?: (target: {
    pluginId: string;
    path: string;
    subPath?: string;
  }) => boolean;
}

export class PullLinkCache {
  private links: readonly PullLink[] = [];
  private lastRefreshAtMs = Number.NEGATIVE_INFINITY;
  private inflight: Promise<void> | null = null;
  private readonly now: () => number;

  constructor(now: () => number = () => Date.now()) {
    this.now = now;
  }

  get pulls(): readonly PullLink[] {
    return this.links;
  }

  refresh(source: PullLinksSource): Promise<void> {
    if (this.inflight !== null) return this.inflight;
    const now = this.now();
    if (now - this.lastRefreshAtMs < REFRESH_INTERVAL_MS) {
      return Promise.resolve();
    }
    this.lastRefreshAtMs = now;
    const request = source
      .call("pullLinks", {})
      .then(({ pulls }) => {
        this.links = pulls;
      })
      .catch(() => undefined)
      .finally(() => {
        this.inflight = null;
      });
    this.inflight = request;
    return request;
  }

  find(href: string): PullLink | null {
    return this.links.find((pull) => pull.url === href) ?? null;
  }
}

const pageCache = new PullLinkCache();

export function refreshPullLinks(source: PullLinksSource): Promise<void> {
  return pageCache.refresh(source);
}

export function openPullOnBoard(
  navigate: BoardNavigate,
  href: string,
  cache: PullLinkCache = pageCache,
): boolean {
  const open = navigate.experimental_toOtherPluginPanel;
  const pull = cache.find(href);
  if (typeof open !== "function" || pull === null) return false;
  return open({
    pluginId: PR_BOARD_PLUGIN_ID,
    path: PR_BOARD_PANEL,
    subPath: pull.subPath,
  });
}

export function findAtQuery(
  lineText: string,
  column: number,
): { query: string; atColumn: number } | null {
  const match = AT_QUERY.exec(lineText.slice(0, column));
  if (match === null) return null;
  const query = match[1] ?? "";
  return { query, atColumn: column - query.length - 1 };
}

export function matchPulls(
  pulls: readonly PullLink[],
  query: string,
): PullLink[] {
  const words = query
    .toLowerCase()
    .split(/\s+/)
    .filter((word) => word !== "");
  return pulls.filter((pull) => {
    const text =
      `${pull.repo}#${pull.number} #${pull.number} ${pull.title} ${pull.author}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

function escapeLinkText(text: string): string {
  return text.replace(/[\\[\]]/g, (char) => `\\${char}`);
}

export function pullMarkdownLink(pull: PullLink): string {
  const text = escapeLinkText(`${pull.repo}#${pull.number}: ${pull.title}`);
  return `[${text}](${pull.url})`;
}

function toCompletion(pull: PullLink): Completion {
  return {
    label: `#${pull.number} ${pull.title}`,
    detail: pull.repo,
    section: "PR Board",
    boost: -1,
    apply: pullMarkdownLink(pull),
  };
}

export function pullCompletionsAt(
  pulls: readonly PullLink[],
  context: CompletionContext,
): CompletionResult | null {
  if (pulls.length === 0) return null;
  const line = context.state.doc.lineAt(context.pos);
  const found = findAtQuery(line.text, context.pos - line.from);
  if (found === null || isInsideCode(context.state, context.pos)) return null;
  const matches = matchPulls(pulls, found.query).slice(0, MENU_LIMIT);
  if (matches.length === 0) return null;
  return {
    from: line.from + found.atColumn,
    to: context.pos,
    options: matches.map(toCompletion),
    filter: false,
  };
}

export function pullLinkSource(
  source: PullLinksSource,
  cache: PullLinkCache = pageCache,
): CompletionSource {
  return async (context) => {
    const line = context.state.doc.lineAt(context.pos);
    if (findAtQuery(line.text, context.pos - line.from) === null) return null;
    const refresh = cache.refresh(source);
    if (cache.pulls.length === 0) await refresh;
    if (context.aborted) return null;
    return pullCompletionsAt(cache.pulls, context);
  };
}
