import { useEffect, useMemo, useRef } from "react";
import {
  definePluginApp,
  experimental_useSidebarThreads,
  useRpc,
} from "@get-bb/plugin-sdk/app";
import { mountMarkReadButton } from "./lib/button.js";
import type { markReadRpc } from "./lib/contract.js";
import { isMarkable } from "./lib/policy.js";

function MarkReadButton() {
  const rpc = useRpc<typeof markReadRpc>();
  const { threads } = experimental_useSidebarThreads();
  const unreadKey = useMemo(
    () =>
      threads
        .filter(
          (thread) =>
            !thread.isArchived && !thread.isHidden && isMarkable(thread),
        )
        .map((thread) => thread.id)
        .join("\n"),
    [threads],
  );
  const button = useRef<ReturnType<typeof mountMarkReadButton> | null>(null);
  useEffect(() => {
    const mounted = mountMarkReadButton(document, {
      markRead: (threadIds) => rpc.call("markRead", { threadIds }),
      alert: (message) => window.alert(message),
    });
    button.current = mounted;
    return () => {
      button.current = null;
      mounted.dispose();
    };
  }, [rpc]);
  useEffect(() => {
    button.current?.setThreadIds(unreadKey === "" ? [] : unreadKey.split("\n"));
  }, [unreadKey, rpc]);
  return null;
}

export default definePluginApp((app) => {
  app.slots.experimental_appOverlay({
    id: "mark-read-button",
    component: MarkReadButton,
  });
});
