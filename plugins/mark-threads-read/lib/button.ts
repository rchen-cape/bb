import type { MarkReadResult } from "./contract.js";

export const HEADER_SELECTOR = '[data-testid="nav-rail-header"]';
const BUTTON_ATTRIBUTE = "data-mark-threads-read-button";
const STYLE_ATTRIBUTE = "data-mark-threads-read-styles";
const SVG_NAMESPACE = "http://www.w3.org/2000/svg";
const ICON_PATHS = ["M18 6 7 17l-5-5", "m22 10-7.5 7.5L13 16"];
const BUTTON_STYLES = `
[${BUTTON_ATTRIBUTE}] {
  flex: 0 0 auto !important;
  width: auto;
  gap: 0.25rem;
  padding-inline: 0.375rem;
  font-variant-numeric: tabular-nums;
}
[${BUTTON_ATTRIBUTE}] > svg {
  width: 1rem;
  height: 1rem;
  flex: none;
}
[${BUTTON_ATTRIBUTE}][data-state="hidden"] {
  display: none;
}
[${BUTTON_ATTRIBUTE}]:disabled {
  opacity: 0.5;
  cursor: default;
}
`;

export interface MarkReadButtonDeps {
  markRead(threadIds: string[]): Promise<MarkReadResult>;
  alert(message: string): void;
}

function plural(count: number) {
  return `${count} unread thread${count === 1 ? "" : "s"}`;
}

function createIcon(doc: Document) {
  const icon = doc.createElementNS(SVG_NAMESPACE, "svg");
  icon.setAttribute("viewBox", "0 0 24 24");
  icon.setAttribute("fill", "none");
  icon.setAttribute("stroke", "currentColor");
  icon.setAttribute("stroke-width", "2");
  icon.setAttribute("stroke-linecap", "round");
  icon.setAttribute("stroke-linejoin", "round");
  icon.setAttribute("aria-hidden", "true");
  for (const data of ICON_PATHS) {
    const path = doc.createElementNS(SVG_NAMESPACE, "path");
    path.setAttribute("d", data);
    icon.append(path);
  }
  return icon;
}

export function mountMarkReadButton(doc: Document, deps: MarkReadButtonDeps) {
  const style = doc.createElement("style");
  style.setAttribute(STYLE_ATTRIBUTE, "");
  style.textContent = BUTTON_STYLES;
  doc.head.append(style);

  let threadIds: readonly string[] = [];
  let busy = false;

  const paint = (button: HTMLButtonElement) => {
    const label = `Mark ${plural(threadIds.length)} as read`;
    button.querySelector("span")!.textContent = String(threadIds.length);
    button.disabled = busy;
    button.dataset.state = threadIds.length === 0 ? "hidden" : "ready";
    button.title = label;
    button.setAttribute("aria-label", label);
  };
  const render = () => {
    for (const button of doc.querySelectorAll<HTMLButtonElement>(
      `[${BUTTON_ATTRIBUTE}]`,
    ))
      paint(button);
  };

  const onClick = async () => {
    if (busy || threadIds.length === 0) return;
    busy = true;
    render();
    try {
      const result = await deps.markRead([...threadIds]);
      const marked = new Set(result.markedThreadIds);
      threadIds = threadIds.filter((threadId) => !marked.has(threadId));
      if (result.failed.length > 0)
        deps.alert(
          `Could not mark ${plural(result.failed.length)} as read:\n\n${result.failed
            .map((entry) => `• ${entry.threadId}: ${entry.message}`)
            .join("\n")}`,
        );
    } catch (error) {
      deps.alert(
        `Mark as read failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    busy = false;
    render();
  };

  const createButton = (header: Element) => {
    const button = doc.createElement("button");
    button.type = "button";
    button.setAttribute(BUTTON_ATTRIBUTE, "");
    const sibling = header.querySelector("button");
    if (sibling !== null) {
      button.className = sibling.className;
      button.classList.remove("flex-1");
    }
    button.append(createIcon(doc), doc.createElement("span"));
    button.addEventListener("click", () => void onClick());
    paint(button);
    return button;
  };

  const ensure = () => {
    for (const header of doc.querySelectorAll(HEADER_SELECTOR)) {
      if (header.querySelector(`[${BUTTON_ATTRIBUTE}]`) !== null) continue;
      header.append(createButton(header));
    }
  };
  ensure();
  const observer = new MutationObserver(ensure);
  observer.observe(doc.body, { childList: true, subtree: true });

  return {
    setThreadIds(next: readonly string[]) {
      threadIds = next;
      render();
    },
    dispose() {
      observer.disconnect();
      style.remove();
      for (const node of doc.querySelectorAll(`[${BUTTON_ATTRIBUTE}]`))
        node.remove();
    },
  };
}
