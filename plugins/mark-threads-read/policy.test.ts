import { describe, expect, it } from "vitest";
import { isMarkable, type ReadCandidate } from "./lib/policy.js";

const unread: ReadCandidate = {
  status: "idle",
  parentThreadId: null,
  lastReadAt: 100,
  latestAttentionAt: 200,
  hasPendingInteraction: false,
};

describe("isMarkable", () => {
  it.each<[string, Partial<ReadCandidate>]>([
    ["an unread finished thread", {}],
    ["an unread failed thread", { status: "error" }],
    ["a thread that was never read", { lastReadAt: null }],
  ])("marks %s", (_, overrides) => {
    expect(isMarkable({ ...unread, ...overrides })).toBe(true);
  });

  it.each<[string, Partial<ReadCandidate>]>([
    ["a read thread", { lastReadAt: 200 }],
    ["a thread that waits on the user", { hasPendingInteraction: true }],
    ["a running thread", { status: "active" }],
    ["a thread that never ran", { status: "pending" }],
    ["a child thread", { parentThreadId: "thr_parent" }],
  ])("keeps %s", (_, overrides) => {
    expect(isMarkable({ ...unread, ...overrides })).toBe(false);
  });
});
