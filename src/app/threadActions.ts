"use server";

import { requestAuth, requestThreadStore } from "@/adapters/supabase";
import {
  isRowId,
  listingRef,
  parseReplyBody,
  parseThreadDraft,
  RateLimited,
  type AddReplyResult,
  type CreateThreadResult,
  type DeleteResult,
  type ListThreadsResult,
} from "@/domain/threads";

/** Anyone can read. A signed-in viewer also learns which posts are their own. */
export async function listThreadsAction(address: unknown): Promise<ListThreadsResult> {
  const listing = listingRef(address);
  if (!listing) return { kind: "invalid" };
  const session = await (await requestAuth()).session();
  try {
    const { store, storage } = await requestThreadStore();
    const threads = await store.list(listing, session?.userId ?? null);
    return { kind: "list", listing, threads, storage, signedIn: session !== null };
  } catch {
    return { kind: "unavailable" };
  }
}

export async function createThreadAction(input: unknown): Promise<CreateThreadResult> {
  const session = await (await requestAuth()).session();
  if (!session) return { kind: "signed_out" };
  const address = input && typeof input === "object" ? (input as { address?: unknown }).address : undefined;
  const listing = listingRef(address);
  const draft = parseThreadDraft(input);
  if (!draft.ok || !listing) {
    return {
      kind: "invalid",
      errors: { ...(listing ? {} : { address: "unrecognized" }), ...(draft.ok ? {} : draft.errors) },
    };
  }
  try {
    const { store } = await requestThreadStore();
    return { kind: "created", thread: await store.createThread(session.userId, listing, draft.draft) };
  } catch (error) {
    return error instanceof RateLimited ? { kind: "rate_limited" } : { kind: "unavailable" };
  }
}

export async function deleteThreadAction(threadId: unknown): Promise<DeleteResult> {
  const session = await (await requestAuth()).session();
  if (!session) return { kind: "signed_out" };
  if (!isRowId(threadId)) return { kind: "invalid" };
  try {
    const { store } = await requestThreadStore();
    return (await store.deleteThread(session.userId, threadId)) ? { kind: "deleted" } : { kind: "not_found" };
  } catch {
    return { kind: "unavailable" };
  }
}

export async function addReplyAction(input: unknown): Promise<AddReplyResult> {
  const session = await (await requestAuth()).session();
  if (!session) return { kind: "signed_out" };
  const record = input && typeof input === "object" ? (input as { threadId?: unknown; body?: unknown }) : {};
  const body = parseReplyBody(record.body);
  if (!body.ok) return { kind: "invalid", errors: body.errors };
  if (!isRowId(record.threadId)) return { kind: "not_found" };
  try {
    const { store } = await requestThreadStore();
    const reply = await store.addReply(session.userId, record.threadId, body.body);
    return reply ? { kind: "created", reply } : { kind: "not_found" };
  } catch (error) {
    return error instanceof RateLimited ? { kind: "rate_limited" } : { kind: "unavailable" };
  }
}

export async function deleteReplyAction(replyId: unknown): Promise<DeleteResult> {
  const session = await (await requestAuth()).session();
  if (!session) return { kind: "signed_out" };
  if (!isRowId(replyId)) return { kind: "invalid" };
  try {
    const { store } = await requestThreadStore();
    return (await store.deleteReply(session.userId, replyId)) ? { kind: "deleted" } : { kind: "not_found" };
  } catch {
    return { kind: "unavailable" };
  }
}
