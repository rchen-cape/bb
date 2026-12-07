---
name: mark-threads-read
description: "How the Mark threads read plugin decides which threads its sidebar button and `bb mark-read` mark as read. Use when the user asks to mark all threads as read, clear the unread threads, or asks why a thread was or was not marked."
---

# Mark threads read

The plugin adds a button next to **New thread** at the top of the sidebar, and
a `bb mark-read` command. Both mark the same threads as read.

## Which threads are marked

A thread is marked as read only when all of these are true:

- It is unread: it has a result that is newer than the last time it was read.
- It is finished: its status is idle or failed. A running thread is kept.
- It has no pending question or approval. Such a thread has an orange row, and
  it stays as it is.
- It is a root thread. Child threads do not show as unread.
- It is not archived and not hidden.

A thread whose last turn ended with a question becomes orange after it is
marked as read. It stays orange until the user replies or dismisses it.

## Button

The button shows a double check mark and the number of unread threads. Its
tooltip reads "Mark N unread threads as read". The number follows the sidebar
live. The button is hidden when no thread is unread.

One click marks the threads that the button counted. A thread that finishes
during the click stays unread.

## Commands

- `bb mark-read` marks every unread thread as read. It prints the marked
  thread IDs and any failures as JSON.
- `bb mark-read --dry-run` lists the ID and title of each unread thread as
  JSON. It changes nothing.

To mark one thread, use `bb thread read <id>`. To undo, use
`bb thread unread <id>`.
