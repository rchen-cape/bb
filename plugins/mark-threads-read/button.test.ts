// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { mountMarkReadButton, type MarkReadButtonDeps } from "./lib/button.js";

function deps(overrides: Partial<MarkReadButtonDeps> = {}): MarkReadButtonDeps {
  return {
    markRead: vi.fn(async (threadIds: string[]) => ({
      markedThreadIds: threadIds,
      failed: [],
    })),
    alert: vi.fn(),
    ...overrides,
  };
}

function renderHeader() {
  document.body.innerHTML =
    '<div data-testid="nav-rail-header"><button class="flex-1 w-auto h-7">New thread</button></div>';
}

const markButton = () =>
  document.querySelector<HTMLButtonElement>("[data-mark-threads-read-button]")!;

const isHidden = () => markButton().dataset.state === "hidden";

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

let mounted: ReturnType<typeof mountMarkReadButton> | undefined;
afterEach(() => {
  mounted?.dispose();
  mounted = undefined;
  document.body.innerHTML = "";
});

describe("mountMarkReadButton", () => {
  it("stays hidden until a thread is unread", () => {
    renderHeader();
    mounted = mountMarkReadButton(document, deps());
    expect(isHidden()).toBe(true);
    mounted.setThreadIds(["thr_1"]);
    expect(isHidden()).toBe(false);
    mounted.setThreadIds([]);
    expect(isHidden()).toBe(true);
  });

  it("shows the unread count after New thread, matching its style", () => {
    renderHeader();
    mounted = mountMarkReadButton(document, deps());
    mounted.setThreadIds(["thr_1", "thr_2"]);
    const button = markButton();
    expect(button.textContent).toBe("2");
    expect(button.title).toBe("Mark 2 unread threads as read");
    expect(button.getAttribute("aria-label")).toBe(button.title);
    expect(button.previousElementSibling?.textContent).toBe("New thread");
    expect(button.classList.contains("h-7")).toBe(true);
    expect(button.classList.contains("flex-1")).toBe(false);
    mounted.setThreadIds(["thr_1"]);
    expect(button.title).toBe("Mark 1 unread thread as read");
  });

  it("marks the listed threads and hides when none stay unread", async () => {
    renderHeader();
    let finish = (): void => undefined;
    const markRead = vi.fn(
      (threadIds: string[]) =>
        new Promise<{ markedThreadIds: string[]; failed: [] }>((resolve) => {
          finish = () => resolve({ markedThreadIds: threadIds, failed: [] });
        }),
    );
    mounted = mountMarkReadButton(document, deps({ markRead }));
    mounted.setThreadIds(["thr_1", "thr_2"]);
    markButton().click();
    markButton().click();
    expect(markRead).toHaveBeenCalledTimes(1);
    expect(markRead).toHaveBeenCalledWith(["thr_1", "thr_2"]);
    expect(markButton().disabled).toBe(true);
    finish();
    await flush();
    expect(markButton().disabled).toBe(false);
    expect(isHidden()).toBe(true);
  });

  it("keeps the failed threads and reports them", async () => {
    renderHeader();
    const alert = vi.fn();
    mounted = mountMarkReadButton(
      document,
      deps({
        alert,
        markRead: async () => ({
          markedThreadIds: ["thr_1"],
          failed: [{ threadId: "thr_2", message: "Thread not found" }],
        }),
      }),
    );
    mounted.setThreadIds(["thr_1", "thr_2"]);
    markButton().click();
    await flush();
    expect(markButton().textContent).toBe("1");
    expect(alert).toHaveBeenCalledWith(
      "Could not mark 1 unread thread as read:\n\n• thr_2: Thread not found",
    );
  });

  it("reports a failed request and stays usable", async () => {
    renderHeader();
    const alert = vi.fn();
    mounted = mountMarkReadButton(
      document,
      deps({
        alert,
        markRead: async () => {
          throw new Error("offline");
        },
      }),
    );
    mounted.setThreadIds(["thr_1"]);
    markButton().click();
    await flush();
    expect(alert).toHaveBeenCalledWith("Mark as read failed: offline");
    expect(markButton().disabled).toBe(false);
    expect(isHidden()).toBe(false);
  });

  it("adds the button again when the header renders again", async () => {
    renderHeader();
    mounted = mountMarkReadButton(document, deps());
    mounted.setThreadIds(["thr_1"]);
    renderHeader();
    await flush();
    expect(
      document.querySelectorAll("[data-mark-threads-read-button]"),
    ).toHaveLength(1);
    expect(markButton().textContent).toBe("1");
  });

  it("removes the button and its styles on dispose", () => {
    renderHeader();
    mounted = mountMarkReadButton(document, deps());
    mounted.dispose();
    mounted = undefined;
    expect(markButton()).toBeNull();
    expect(
      document.querySelector("[data-mark-threads-read-styles]"),
    ).toBeNull();
  });
});
