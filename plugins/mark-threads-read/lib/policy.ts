export interface ReadCandidate {
  status: string;
  parentThreadId: string | null;
  lastReadAt: number | null;
  latestAttentionAt: number;
  hasPendingInteraction: boolean;
}

export function isMarkable(thread: ReadCandidate) {
  return (
    thread.parentThreadId === null &&
    (thread.status === "idle" || thread.status === "error") &&
    (thread.lastReadAt ?? 0) < thread.latestAttentionAt &&
    !thread.hasPendingInteraction
  );
}
