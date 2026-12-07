import {
  createFakePluginHost,
  makeThreadResponse,
} from "@get-bb/plugin-sdk/testing";
import { afterEach, describe, expect, it, vi } from "vitest";
import plugin from "./server.js";

type Overrides = Parameters<typeof makeThreadResponse>[0] & {
  hasPendingInteraction?: boolean;
};

function entry(id: string, overrides: Overrides = {}) {
  return {
    ...makeThreadResponse({
      id,
      title: `Title ${id}`,
      status: "idle",
      lastReadAt: 100,
      latestAttentionAt: 200,
      ...overrides,
    }),
    hasPendingInteraction: overrides.hasPendingInteraction ?? false,
  };
}

const threads = [
  entry("thr_unread"),
  entry("thr_failed", { status: "error" }),
  entry("thr_read", { lastReadAt: 200 }),
  entry("thr_waiting", { hasPendingInteraction: true }),
  entry("thr_running", { status: "active" }),
];

let dispose: (() => Promise<void>) | undefined;
afterEach(async () => {
  await dispose?.();
  dispose = undefined;
});

async function start(
  markRead = vi.fn(async ({ threadId }: { threadId: string }) =>
    entry(threadId),
  ),
) {
  const list = vi.fn(async () => threads);
  const { bb, harness } = createFakePluginHost({
    pluginId: "mark-threads-read",
    sdk: { threads: { list, markRead } },
  });
  await plugin(bb);
  dispose = () => harness.lifecycle.dispose();
  const marked = () =>
    markRead.mock.calls.map(([args]) => args.threadId).sort();
  return { harness, list, marked };
}

describe("mark-threads-read", () => {
  it("asks only for visible root threads that are not archived", async () => {
    const { harness, list } = await start();
    await harness.behavior.runCli(["--dry-run"]);
    expect(list).toHaveBeenCalledWith(
      expect.objectContaining({
        archived: false,
        hasParent: false,
        includeHidden: false,
      }),
    );
  });

  it("marks every unread thread that does not wait on the user", async () => {
    const { harness, marked } = await start();
    const result = await harness.behavior.runCli([]);
    expect(result.exitCode).toBe(0);
    expect(marked()).toEqual(["thr_failed", "thr_unread"]);
    expect(JSON.parse(result.stdout ?? "").markedThreadIds.sort()).toEqual([
      "thr_failed",
      "thr_unread",
    ]);
  });

  it("lists the unread threads and marks nothing on a dry run", async () => {
    const { harness, marked } = await start();
    const result = await harness.behavior.runCli(["--dry-run"]);
    expect(JSON.parse(result.stdout ?? "")).toEqual({
      threads: [
        { id: "thr_unread", title: "Title thr_unread" },
        { id: "thr_failed", title: "Title thr_failed" },
      ],
    });
    expect(marked()).toEqual([]);
  });

  it("marks only the requested threads that are still unread", async () => {
    const { harness, marked } = await start();
    const result = await harness.behavior.callRpc("markRead", {
      threadIds: ["thr_unread", "thr_read", "thr_waiting", "thr_gone"],
    });
    expect(result).toEqual({ markedThreadIds: ["thr_unread"], failed: [] });
    expect(marked()).toEqual(["thr_unread"]);
  });

  it("reports the threads that it could not mark", async () => {
    const { harness } = await start(
      vi.fn(async ({ threadId }: { threadId: string }) => {
        if (threadId === "thr_failed") throw new Error("Thread not found");
        return entry(threadId);
      }),
    );
    expect(
      await harness.behavior.callRpc("markRead", {
        threadIds: ["thr_unread", "thr_failed"],
      }),
    ).toEqual({
      markedThreadIds: ["thr_unread"],
      failed: [{ threadId: "thr_failed", message: "Thread not found" }],
    });
  });
});
