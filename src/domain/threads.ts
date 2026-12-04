import type { UserId } from "./auth";
import { streetKey } from "./streetKey";

/** Where thread rows came from. "memory" means Supabase is not configured and rows live in this process. */
export type ThreadStorage = "supabase" | "memory";

export const TITLE_MAX = 120;
export const BODY_MAX = 4000;
/** Newest threads shown per listing. Replies come back inside each thread, so the feed stays bounded. */
export const THREADS_PER_LISTING = 50;

/** A building. Every unit at the same street address shares one listing. */
export interface ListingRef {
  key: string;
  displayAddress: string;
}

/**
 * What a reader sees. Authors are anonymous: there is no author field, only whether the viewer wrote it.
 * Keep it that way. Nothing that identifies an author may be added to these types.
 */
export interface ReplyView {
  id: string;
  threadId: string;
  body: string;
  createdAt: string;
  mine: boolean;
}

export interface ThreadView {
  id: string;
  title: string;
  body: string;
  createdAt: string;
  mine: boolean;
  replies: ReplyView[];
}

export interface ThreadDraft {
  title: string;
  body: string;
}

export type DraftProblem = "missing" | "too_long";
export type DraftErrors = { address?: "unrecognized"; title?: DraftProblem; body?: DraftProblem };

/** Raised by a store when the author posted too often. The database enforces the limit. */
export class RateLimited extends Error {
  constructor() {
    super("rate_limited");
    this.name = "RateLimited";
  }
}

export interface ThreadStore {
  list(listing: ListingRef, viewer: UserId | null): Promise<ThreadView[]>;
  createThread(author: UserId, listing: ListingRef, draft: ThreadDraft): Promise<ThreadView>;
  /** False when no thread with that id belongs to the author. */
  deleteThread(author: UserId, threadId: string): Promise<boolean>;
  /** Null when the thread does not exist. */
  addReply(author: UserId, threadId: string, body: string): Promise<ReplyView | null>;
  /** False when no reply with that id belongs to the author. */
  deleteReply(author: UserId, replyId: string): Promise<boolean>;
}

export type ListThreadsResult =
  | { kind: "list"; listing: ListingRef; threads: ThreadView[]; storage: ThreadStorage; signedIn: boolean }
  | { kind: "invalid" }
  | { kind: "unavailable" };

export type CreateThreadResult =
  | { kind: "created"; thread: ThreadView }
  | { kind: "signed_out" }
  | { kind: "invalid"; errors: DraftErrors }
  | { kind: "rate_limited" }
  | { kind: "unavailable" };

export type AddReplyResult =
  | { kind: "created"; reply: ReplyView }
  | { kind: "signed_out" }
  | { kind: "invalid"; errors: DraftErrors }
  | { kind: "not_found" }
  | { kind: "rate_limited" }
  | { kind: "unavailable" };

export type DeleteResult =
  | { kind: "deleted" }
  | { kind: "signed_out" }
  | { kind: "invalid" }
  | { kind: "not_found" }
  | { kind: "unavailable" };

const HOUSE_NUMBER_AND_STREET = /^\d+[a-z]?\s+\S+/;
const STATE_AND_ZIP = /\s+(oh|ohio)(\s+\d{5}(-\d{4})?)?$/;
const ZIP = /\s+\d{5}(-\d{4})?$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The building an address belongs to. "2115 Summit St, Apt 2, Columbus, OH 43201" and "2115 Summit Street"
 * are the same listing. Null when the text has no house number and street, so vague input never opens a thread.
 */
export function listingRef(address: unknown): ListingRef | null {
  if (typeof address !== "string") return null;
  const displayAddress = address.trim().replace(/\s+/g, " ");
  if (displayAddress.length === 0 || displayAddress.length > 200) return null;
  const key = streetKey(displayAddress).replace(ZIP, "").replace(STATE_AND_ZIP, "").trim();
  if (!HOUSE_NUMBER_AND_STREET.test(key)) return null;
  return { key, displayAddress };
}

export function isRowId(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

export function parseThreadDraft(
  input: unknown,
): { ok: true; draft: ThreadDraft } | { ok: false; errors: DraftErrors } {
  const record = objectRecord(input);
  const title = textProblem(record?.title, TITLE_MAX);
  const body = textProblem(record?.body, BODY_MAX);
  if (title.problem || body.problem) {
    const errors: DraftErrors = {};
    if (title.problem) errors.title = title.problem;
    if (body.problem) errors.body = body.problem;
    return { ok: false, errors };
  }
  return { ok: true, draft: { title: title.text, body: body.text } };
}

export function parseReplyBody(input: unknown): { ok: true; body: string } | { ok: false; errors: DraftErrors } {
  const body = textProblem(input, BODY_MAX);
  if (body.problem) return { ok: false, errors: { body: body.problem } };
  return { ok: true, body: body.text };
}

function textProblem(value: unknown, max: number): { text: string; problem?: DraftProblem } {
  const text = typeof value === "string" ? value.trim() : "";
  if (text.length === 0) return { text, problem: "missing" };
  if (text.length > max) return { text, problem: "too_long" };
  return { text };
}

function objectRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

interface StoredThread {
  id: string;
  listingKey: string;
  authorId: UserId;
  title: string;
  body: string;
  createdAt: string;
}

interface StoredReply {
  id: string;
  threadId: string;
  authorId: UserId;
  body: string;
  createdAt: string;
}

/** Process-local store for tests and for running without Supabase. No rate limit: that lives in Postgres. */
export function memoryThreadStore(now: () => Date = () => new Date()): ThreadStore {
  const threads: StoredThread[] = [];
  const replies: StoredReply[] = [];

  const replyView = (reply: StoredReply, viewer: UserId | null): ReplyView => ({
    id: reply.id,
    threadId: reply.threadId,
    body: reply.body,
    createdAt: reply.createdAt,
    mine: viewer !== null && reply.authorId === viewer,
  });

  const threadView = (thread: StoredThread, viewer: UserId | null): ThreadView => ({
    id: thread.id,
    title: thread.title,
    body: thread.body,
    createdAt: thread.createdAt,
    mine: viewer !== null && thread.authorId === viewer,
    replies: replies
      .filter((reply) => reply.threadId === thread.id)
      .sort(oldestFirst)
      .map((reply) => replyView(reply, viewer)),
  });

  return {
    async list(listing, viewer) {
      return threads
        .filter((thread) => thread.listingKey === listing.key)
        .reverse()
        .sort((a, b) => oldestFirst(b, a))
        .slice(0, THREADS_PER_LISTING)
        .map((thread) => threadView(thread, viewer));
    },
    async createThread(author, listing, draft) {
      const thread: StoredThread = {
        id: crypto.randomUUID(),
        listingKey: listing.key,
        authorId: author,
        title: draft.title,
        body: draft.body,
        createdAt: now().toISOString(),
      };
      threads.push(thread);
      return threadView(thread, author);
    },
    async deleteThread(author, threadId) {
      const index = threads.findIndex((thread) => thread.id === threadId && thread.authorId === author);
      if (index === -1) return false;
      threads.splice(index, 1);
      for (let i = replies.length - 1; i >= 0; i--) {
        if (replies[i].threadId === threadId) replies.splice(i, 1);
      }
      return true;
    },
    async addReply(author, threadId, body) {
      if (!threads.some((thread) => thread.id === threadId)) return null;
      const reply: StoredReply = {
        id: crypto.randomUUID(),
        threadId,
        authorId: author,
        body,
        createdAt: now().toISOString(),
      };
      replies.push(reply);
      return replyView(reply, author);
    },
    async deleteReply(author, replyId) {
      const index = replies.findIndex((reply) => reply.id === replyId && reply.authorId === author);
      if (index === -1) return false;
      replies.splice(index, 1);
      return true;
    },
  };
}

/** Sort is stable, so ties on createdAt keep the order the caller passed in. */
function oldestFirst(a: { createdAt: string }, b: { createdAt: string }): number {
  return a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0;
}
