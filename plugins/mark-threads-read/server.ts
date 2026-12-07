import {
  cliCommand,
  defineCli,
  type BbPluginApi,
  type PluginCliResult,
} from "@get-bb/plugin-sdk";
import { markReadRpc } from "./lib/contract.js";
import { createService } from "./lib/service.js";

async function output(work: () => Promise<unknown>): Promise<PluginCliResult> {
  try {
    return {
      exitCode: 0,
      stdout: JSON.stringify(await work(), null, 2) + "\n",
    };
  } catch (error) {
    return {
      exitCode: 1,
      stderr: (error instanceof Error ? error.message : String(error)) + "\n",
    };
  }
}

export default function plugin(bb: BbPluginApi) {
  const service = createService(bb);
  bb.rpc.register(markReadRpc, {
    markRead: ({ threadIds }) => service.markRead(new Set(threadIds)),
  });
  bb.cli.register(
    defineCli({
      name: "mark-read",
      summary:
        "Mark every unread thread that does not wait on you as read (JSON output)",
      root: cliCommand({
        summary:
          "Mark the unread threads as read; pass --dry-run to only list them",
        options: {
          "dry-run": {
            type: "boolean",
            description: "List the unread threads and change nothing",
          },
        },
        run: ({ options }) =>
          output(() =>
            options["dry-run"] ? service.preview() : service.markRead(null),
          ),
      }),
      commands: {},
    }),
  );
}
