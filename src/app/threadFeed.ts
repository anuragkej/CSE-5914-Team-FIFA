import { BODY_MAX, TITLE_MAX, type DraftErrors, type ReplyView, type ThreadView } from "@/domain/threads";

/** Pure updates the threads panel applies after a server action succeeds, so it does not refetch. */

export function withThread(threads: ThreadView[], thread: ThreadView): ThreadView[] {
  return [thread, ...threads.filter((existing) => existing.id !== thread.id)];
}

export function withoutThread(threads: ThreadView[], threadId: string): ThreadView[] {
  return threads.filter((thread) => thread.id !== threadId);
}

export function withReply(threads: ThreadView[], reply: ReplyView): ThreadView[] {
  return threads.map((thread) =>
    thread.id === reply.threadId
      ? { ...thread, replies: [...thread.replies.filter((existing) => existing.id !== reply.id), reply] }
      : thread,
  );
}

export function withoutReply(threads: ThreadView[], replyId: string): ThreadView[] {
  return threads.map((thread) =>
    thread.replies.some((reply) => reply.id === replyId)
      ? { ...thread, replies: thread.replies.filter((reply) => reply.id !== replyId) }
      : thread,
  );
}

export function authorLabel(mine: boolean): string {
  return mine ? "You" : "Tenant";
}

export function countLabel(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

export function draftErrorText(errors: DraftErrors): string[] {
  const lines: string[] = [];
  if (errors.address) lines.push("Enter a street address with a house number, like 2115 Summit St.");
  if (errors.title === "missing") lines.push("Add a title.");
  if (errors.title === "too_long") lines.push(`Keep the title under ${TITLE_MAX} characters.`);
  if (errors.body === "missing") lines.push("Write something first.");
  if (errors.body === "too_long") lines.push(`Keep it under ${BODY_MAX} characters.`);
  return lines;
}

export const FAILURE_TEXT = {
  signed_out: "Your session ended. Log in again to post.",
  rate_limited: "You've posted a lot this hour. Try again later.",
  unavailable: "Could not reach the server. Try again.",
  thread_gone: "That thread was deleted.",
  already_gone: "That post was already deleted.",
} as const;
