import type { BbPluginApi } from "@get-bb/plugin-sdk";
import { z } from "zod";

export const PR_BOARD_PLUGIN_ID = "pr-board";
export const PR_BOARD_PANEL = "board";

const PR_BOARD_TIMEOUT_MS = 10_000;

export const pullLinkSchema = z.object({
  repo: z.string(),
  number: z.number().int().positive(),
  title: z.string(),
  url: z.string(),
  column: z.string(),
  author: z.string(),
  subPath: z.string(),
});

export type PullLink = z.infer<typeof pullLinkSchema>;

export const pullLinksResultSchema = z.object({
  pulls: z.array(pullLinkSchema),
});

const boardPullLinksSchema = z.object({
  pulls: z.array(pullLinkSchema.loose()),
});

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export async function readPullLinks(
  bb: Pick<BbPluginApi, "sdk" | "log">,
): Promise<PullLink[]> {
  try {
    const { pulls } = await bb.sdk.plugins.callRpc({
      pluginId: PR_BOARD_PLUGIN_ID,
      method: "pullLinks",
      input: {},
      outputSchema: boardPullLinksSchema,
      signal: AbortSignal.timeout(PR_BOARD_TIMEOUT_MS),
    });
    return pulls.map(
      ({ repo, number, title, url, column, author, subPath }) => ({
        repo,
        number,
        title,
        url,
        column,
        author,
        subPath,
      }),
    );
  } catch (error) {
    bb.log.debug(`could not list PR Board pull requests: ${errorText(error)}`);
    return [];
  }
}
