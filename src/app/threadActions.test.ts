import { beforeEach, describe, expect, it, vi } from "vitest";
import { memoryThreadStore, RateLimited, type ThreadStore } from "@/domain/threads";
import {
  addReplyAction,
  createThreadAction,
  deleteReplyAction,
  deleteThreadAction,
  listThreadsAction,
} from "./threadActions";

const auth = vi.hoisted(() => ({ session: vi.fn() }));
const threads = vi.hoisted(() => ({ requestThreadStore: vi.fn() }));

vi.mock("@/adapters/supabase", () => ({
  requestAuth: async () => auth,
  requestThreadStore: threads.requestThreadStore,
}));

const alice = { userId: "student-a", email: "a@osu.edu" };
const bob = { userId: "student-b", email: "b@osu.edu" };
const address = "2115 Summit St, Apt 2";

let store: ThreadStore;

beforeEach(() => {
  auth.session.mockReset();
  store = memoryThreadStore();
  threads.requestThreadStore.mockReset();
  threads.requestThreadStore.mockImplementation(async () => ({ store, storage: "memory" }));
});

describe("listThreadsAction", () => {
  it("lets a signed-out visitor read", async () => {
    auth.session.mockResolvedValue(alice);
    await createThreadAction({ address, title: "Heat", body: "Included?" });

    auth.session.mockResolvedValue(null);
    const result = await listThreadsAction("2115 Summit Street");
    expect(result.kind).toBe("list");
    if (result.kind !== "list") return;
    expect(result.listing.key).toBe("2115 summit st");
    expect(result.threads.map((t) => [t.title, t.mine])).toEqual([["Heat", false]]);
    expect(result.signedIn).toBe(false);
  });

  it("rejects an address it cannot place", async () => {
    auth.session.mockResolvedValue(null);
    expect(await listThreadsAction("near campus")).toEqual({ kind: "invalid" });
    expect(threads.requestThreadStore).not.toHaveBeenCalled();
  });

  it("reports an outage instead of an empty list", async () => {
    auth.session.mockResolvedValue(null);
    threads.requestThreadStore.mockResolvedValue({
      store: { ...memoryThreadStore(), list: async () => Promise.reject(new Error("down")) },
      storage: "supabase",
    });
    expect(await listThreadsAction(address)).toEqual({ kind: "unavailable" });
  });
});

describe("createThreadAction", () => {
  it("does not post for a signed-out visitor", async () => {
    auth.session.mockResolvedValue(null);
    expect(await createThreadAction({ address, title: "Heat", body: "Included?" })).toEqual({ kind: "signed_out" });
    expect(threads.requestThreadStore).not.toHaveBeenCalled();
  });

  it("names the bad fields", async () => {
    auth.session.mockResolvedValue(alice);
    expect(await createThreadAction({ address: "somewhere", title: "", body: "ok" })).toEqual({
      kind: "invalid",
      errors: { address: "unrecognized", title: "missing" },
    });
  });

  it("returns the new thread as the author's own, with no author field", async () => {
    auth.session.mockResolvedValue(alice);
    const result = await createThreadAction({ address, title: " Heat ", body: "Included?" });
    expect(result.kind).toBe("created");
    if (result.kind !== "created") return;
    expect(result.thread).toMatchObject({ title: "Heat", body: "Included?", mine: true, replies: [] });
    expect(JSON.stringify(result)).not.toContain(alice.userId);
  });

  it("passes the database rate limit through", async () => {
    auth.session.mockResolvedValue(alice);
    store.createThread = async () => Promise.reject(new RateLimited());
    expect(await createThreadAction({ address, title: "Heat", body: "?" })).toEqual({ kind: "rate_limited" });
  });
});

describe("replies and deletes", () => {
  async function aliceThreadId(): Promise<string> {
    auth.session.mockResolvedValue(alice);
    const created = await createThreadAction({ address, title: "Heat", body: "Included?" });
    if (created.kind !== "created") throw new Error("setup failed");
    return created.thread.id;
  }

  it("lets another student reply, and only that student delete the reply", async () => {
    const threadId = await aliceThreadId();

    auth.session.mockResolvedValue(bob);
    const reply = await addReplyAction({ threadId, body: "Gas is extra." });
    expect(reply.kind).toBe("created");
    if (reply.kind !== "created") return;

    auth.session.mockResolvedValue(alice);
    expect(await deleteReplyAction(reply.reply.id)).toEqual({ kind: "not_found" });

    auth.session.mockResolvedValue(bob);
    expect(await deleteReplyAction(reply.reply.id)).toEqual({ kind: "deleted" });
  });

  it("refuses replies from signed-out visitors and to missing threads", async () => {
    const threadId = await aliceThreadId();

    auth.session.mockResolvedValue(null);
    expect(await addReplyAction({ threadId, body: "hi" })).toEqual({ kind: "signed_out" });

    auth.session.mockResolvedValue(bob);
    expect(await addReplyAction({ threadId: crypto.randomUUID(), body: "hi" })).toEqual({ kind: "not_found" });
    expect(await addReplyAction({ threadId: "not-a-uuid", body: "hi" })).toEqual({ kind: "not_found" });
    expect(await addReplyAction({ threadId, body: "  " })).toEqual({ kind: "invalid", errors: { body: "missing" } });
  });

  it("lets only the author delete a thread", async () => {
    const threadId = await aliceThreadId();

    auth.session.mockResolvedValue(null);
    expect(await deleteThreadAction(threadId)).toEqual({ kind: "signed_out" });

    auth.session.mockResolvedValue(bob);
    expect(await deleteThreadAction(threadId)).toEqual({ kind: "not_found" });
    expect(await deleteThreadAction("garbage")).toEqual({ kind: "invalid" });

    auth.session.mockResolvedValue(alice);
    expect(await deleteThreadAction(threadId)).toEqual({ kind: "deleted" });
    const listed = await listThreadsAction(address);
    expect(listed.kind === "list" && listed.threads).toEqual([]);
  });
});
