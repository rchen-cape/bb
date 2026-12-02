import { CompletionContext, type Completion } from "@codemirror/autocomplete";
import { describe, expect, it, vi } from "vitest";
import { markdownState } from "./live-preview/test-support.js";
import {
  PullLinkCache,
  findAtQuery,
  matchPulls,
  openPullOnBoard,
  pullCompletionsAt,
  pullLinkSource,
  pullMarkdownLink,
  type PullLinksSource,
} from "./pr-completion.js";
import type { PullLink } from "./pr-links.js";

function pull(
  number: number,
  title: string,
  overrides: Partial<PullLink> = {},
): PullLink {
  return {
    repo: "acme/app",
    number,
    title,
    url: `https://github.com/acme/app/pull/${number}`,
    column: "open",
    author: "alice",
    subPath: `pr/acme/app/${number}`,
    ...overrides,
  };
}

const LOGIN = pull(12, "Fix login redirect");
const CACHE = pull(7, "Add [beta] cache", { author: "bob" });

function contextAt(doc: string, pos = doc.length): CompletionContext {
  return new CompletionContext(markdownState(doc), pos, false);
}

function applied(doc: string, completion: Completion, from: number): string {
  return `${doc.slice(0, from)}${String(completion.apply)}`;
}

async function cacheWith(pulls: PullLink[]): Promise<PullLinkCache> {
  const cache = new PullLinkCache();
  await cache.refresh({ call: async () => ({ pulls }) });
  return cache;
}

describe("findAtQuery", () => {
  it.each([
    ["@", { query: "", atColumn: 0 }],
    ["see @log", { query: "log", atColumn: 4 }],
    ["see @acme/app#12", { query: "acme/app#12", atColumn: 4 }],
    ["mail@host", null],
    ["no at here", null],
  ])("reads %j", (line, expected) => {
    expect(findAtQuery(line, line.length)).toEqual(expected);
  });
});

describe("matchPulls", () => {
  it("needs every word in the repo, number, title, or author", () => {
    expect(matchPulls([LOGIN, CACHE], "login")).toEqual([LOGIN]);
    expect(matchPulls([LOGIN, CACHE], "#7")).toEqual([CACHE]);
    expect(matchPulls([LOGIN, CACHE], "bob cache")).toEqual([CACHE]);
    expect(matchPulls([LOGIN, CACHE], "")).toEqual([LOGIN, CACHE]);
  });
});

describe("pullCompletionsAt", () => {
  it("replaces the @ text with a Markdown link to the PR on GitHub", () => {
    const doc = "Follow up on @login";
    const result = pullCompletionsAt([LOGIN, CACHE], contextAt(doc));
    const option = result?.options[0];
    if (result === null || option === undefined) {
      throw new Error("no PR offered");
    }
    expect(result.from).toBe(doc.indexOf("@"));
    expect(result.options.map((entry) => entry.label)).toEqual([
      "#12 Fix login redirect",
    ]);
    expect(applied(doc, option, result.from)).toBe(
      "Follow up on [acme/app#12: Fix login redirect](https://github.com/acme/app/pull/12)",
    );
  });

  it("escapes brackets in the title so the link stays one link", () => {
    expect(pullMarkdownLink(CACHE)).toBe(
      "[acme/app#7: Add \\[beta\\] cache](https://github.com/acme/app/pull/7)",
    );
  });

  it("offers nothing inside code or when no PR matches", () => {
    expect(pullCompletionsAt([LOGIN], contextAt("`@log"))).toBeNull();
    expect(pullCompletionsAt([LOGIN], contextAt("@zzz"))).toBeNull();
    expect(pullCompletionsAt([], contextAt("@"))).toBeNull();
  });
});

describe("pullLinkSource", () => {
  it("waits for the first PR list, then reads the board at most every 2 seconds", async () => {
    let now = 0;
    const cache = new PullLinkCache(() => now);
    const call = vi.fn<PullLinksSource["call"]>(async () => ({
      pulls: [LOGIN],
    }));
    const source = pullLinkSource({ call }, cache);
    expect((await source(contextAt("@log")))?.options).toHaveLength(1);
    await source(contextAt("@lo"));
    expect(call).toHaveBeenCalledTimes(1);
    now = 2_000;
    await source(contextAt("@l"));
    expect(call).toHaveBeenCalledTimes(2);
  });

  it("does not ask PR Board when the cursor is not after an @", async () => {
    const call = vi.fn<PullLinksSource["call"]>(async () => ({
      pulls: [LOGIN],
    }));
    const source = pullLinkSource({ call }, new PullLinkCache());
    expect(await source(contextAt("plain text"))).toBeNull();
    expect(call).not.toHaveBeenCalled();
  });
});

describe("openPullOnBoard", () => {
  function navigate(accepts: boolean) {
    return {
      openUrl: vi.fn(() => true),
      experimental_toOtherPluginPanel: vi.fn(() => accepts),
    };
  }

  it("opens a board PR's review page on the PR Board", async () => {
    const nav = navigate(true);
    expect(openPullOnBoard(nav, LOGIN.url, await cacheWith([LOGIN]))).toBe(
      true,
    );
    expect(nav.experimental_toOtherPluginPanel).toHaveBeenCalledWith({
      pluginId: "pr-board",
      path: "board",
      subPath: "pr/acme/app/12",
    });
  });

  it("leaves PRs off the board, a missing PR Board, and older hosts to the caller", async () => {
    const cache = await cacheWith([LOGIN]);
    expect(openPullOnBoard(navigate(false), LOGIN.url, cache)).toBe(false);
    expect(
      openPullOnBoard(
        navigate(true),
        "https://github.com/acme/app/pull/99",
        cache,
      ),
    ).toBe(false);
    expect(openPullOnBoard({ openUrl: () => true }, LOGIN.url, cache)).toBe(
      false,
    );
  });
});
