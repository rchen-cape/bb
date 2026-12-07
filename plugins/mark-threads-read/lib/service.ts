import type { BbPluginApi } from "@get-bb/plugin-sdk";
import type { MarkReadResult } from "./contract.js";
import { isMarkable } from "./policy.js";

const PAGE_SIZE = 500;

export function createService(bb: BbPluginApi) {
  async function unreadThreads() {
    const rows: Awaited<ReturnType<typeof bb.sdk.threads.list>> = [];
    for (let offset = 0; ; offset += PAGE_SIZE) {
      const page = await bb.sdk.threads.list({
        archived: false,
        hasParent: false,
        includeHidden: false,
        limit: PAGE_SIZE,
        offset,
      });
      rows.push(...page);
      if (page.length < PAGE_SIZE) break;
    }
    return rows.filter(isMarkable);
  }

  async function preview() {
    return {
      threads: (await unreadThreads()).map((thread) => ({
        id: thread.id,
        title: thread.title ?? thread.titleFallback ?? thread.id,
      })),
    };
  }

  async function markRead(only: ReadonlySet<string> | null) {
    const result: MarkReadResult = { markedThreadIds: [], failed: [] };
    const threads = (await unreadThreads()).filter(
      (thread) => only === null || only.has(thread.id),
    );
    await Promise.all(
      threads.map(async ({ id: threadId }) => {
        try {
          await bb.sdk.threads.markRead({ threadId });
          result.markedThreadIds.push(threadId);
        } catch (error) {
          result.failed.push({
            threadId,
            message: error instanceof Error ? error.message : String(error),
          });
        }
      }),
    );
    bb.log.info(
      `marked ${result.markedThreadIds.length} threads read, ${result.failed.length} failed`,
    );
    return result;
  }

  return { preview, markRead };
}
