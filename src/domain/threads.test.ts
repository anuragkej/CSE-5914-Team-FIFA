import { describe, expect, it } from "vitest";
import type { UserId } from "./auth";
import {
  BODY_MAX,
  isRowId,
  listingRef,
  memoryThreadStore,
  parseReplyBody,
  parseThreadDraft,
  THREADS_PER_LISTING,
  TITLE_MAX,
  type ListingRef,
} from "./threads";

const alice = "student-a" as UserId;
const bob = "student-b" as UserId;
const summit = listingRef("2115 Summit St")!;
const norwich = listingRef("77 E Norwich Ave")!;

function tickingClock(): () => Date {
  let t = Date.parse("2026-11-18T12:00:00Z");
  return () => new Date((t += 1000));
}

describe("listingRef", () => {
  it("puts every unit in a building on one listing", () => {
    const keys = [
      "2115 Summit St",
      "2115 Summit Street",
      "2115 Summit St, Apt 2, Columbus, OH 43201",
      "  2115   summit st #4B ",
      "2115 Summit St, OH 43201",
      "2115 Summit St 43201",
    ].map((address) => listingRef(address)?.key);
    expect(new Set(keys)).toEqual(new Set(["2115 summit st"]));
  });

  it("keeps different buildings apart", () => {
    expect(summit.key).not.toBe(norwich.key);
    expect(listingRef("2117 Summit St")?.key).not.toBe(summit.key);
  });

  it("keeps the address the student typed for display", () => {
    expect(listingRef(" 2115 Summit St,  Apt 2 ")?.displayAddress).toBe("2115 Summit St, Apt 2");
  });

  it("refuses text that is not a street address", () => {
    for (const value of ["", "   ", "my place near campus", "Summit St", null, 42, undefined, "1".repeat(201)]) {
      expect(listingRef(value)).toBeNull();
    }
  });
});

describe("drafts", () => {
  it("trims and accepts a thread", () => {
    expect(parseThreadDraft({ title: "  Heat?  ", body: " Is the heat included? " })).toEqual({
      ok: true,
      draft: { title: "Heat?", body: "Is the heat included?" },
    });
  });

  it("names every problem at once", () => {
    expect(parseThreadDraft({ title: "  ", body: "x".repeat(BODY_MAX + 1) })).toEqual({
      ok: false,
      errors: { title: "missing", body: "too_long" },
    });
    expect(parseThreadDraft({ title: "x".repeat(TITLE_MAX + 1), body: "ok" })).toEqual({
      ok: false,
      errors: { title: "too_long" },
    });
    expect(parseThreadDraft(null)).toEqual({ ok: false, errors: { title: "missing", body: "missing" } });
  });

  it("checks a reply body", () => {
    expect(parseReplyBody(" yes ")).toEqual({ ok: true, body: "yes" });
    expect(parseReplyBody(7)).toEqual({ ok: false, errors: { body: "missing" } });
  });

  it("accepts only uuids as row ids", () => {
    expect(isRowId(crypto.randomUUID())).toBe(true);
    expect(isRowId("1; drop table threads")).toBe(false);
    expect(isRowId(undefined)).toBe(false);
  });
});

describe("memoryThreadStore", () => {
  it("never tells a reader who wrote a post", async () => {
    const store = memoryThreadStore(tickingClock());
    const thread = await store.createThread(alice, summit, { title: "Mold", body: "Bathroom ceiling." });
    await store.addReply(bob, thread.id, "Same in 2B.");

    for (const viewer of [alice, bob, null]) {
      const serialized = JSON.stringify(await store.list(summit, viewer));
      expect(serialized).not.toContain(alice);
      expect(serialized).not.toContain(bob);
    }
  });

  it("marks only the viewer's own posts as mine", async () => {
    const store = memoryThreadStore(tickingClock());
    const thread = await store.createThread(alice, summit, { title: "Mold", body: "Bathroom ceiling." });
    await store.addReply(bob, thread.id, "Same in 2B.");

    const [asAlice] = await store.list(summit, alice);
    expect(asAlice.mine).toBe(true);
    expect(asAlice.replies.map((reply) => reply.mine)).toEqual([false]);

    const [asBob] = await store.list(summit, bob);
    expect(asBob.mine).toBe(false);
    expect(asBob.replies.map((reply) => reply.mine)).toEqual([true]);

    const [signedOut] = await store.list(summit, null);
    expect(signedOut.mine).toBe(false);
    expect(signedOut.replies[0].mine).toBe(false);
  });

  it("shows a building's threads to every unit in it and to no other building", async () => {
    const store = memoryThreadStore(tickingClock());
    await store.createThread(alice, listingRef("2115 Summit St, Apt 2")!, { title: "Parking", body: "Lot full." });

    expect((await store.list(listingRef("2115 Summit Street #4")!, null)).map((t) => t.title)).toEqual(["Parking"]);
    expect(await store.list(norwich, null)).toEqual([]);
  });

  it("lists newest threads first with replies oldest first, capped per listing", async () => {
    const store = memoryThreadStore(tickingClock());
    const first = await store.createThread(alice, summit, { title: "first", body: "." });
    await store.createThread(alice, summit, { title: "second", body: "." });
    await store.addReply(bob, first.id, "reply 1");
    await store.addReply(alice, first.id, "reply 2");

    const listed = await store.list(summit, null);
    expect(listed.map((t) => t.title)).toEqual(["second", "first"]);
    expect(listed[1].replies.map((r) => r.body)).toEqual(["reply 1", "reply 2"]);

    for (let i = 0; i < THREADS_PER_LISTING; i++) {
      await store.createThread(bob, summit, { title: `bulk ${i}`, body: "." });
    }
    const capped = await store.list(summit, null);
    expect(capped).toHaveLength(THREADS_PER_LISTING);
    expect(capped[0].title).toBe(`bulk ${THREADS_PER_LISTING - 1}`);
  });

  it("lets only the author delete a thread, and takes its replies with it", async () => {
    const store = memoryThreadStore(tickingClock());
    const thread = await store.createThread(alice, summit, { title: "Mold", body: "." });
    const reply = await store.addReply(bob, thread.id, "Same.");

    expect(await store.deleteThread(bob, thread.id)).toBe(false);
    expect(await store.list(summit, null)).toHaveLength(1);

    expect(await store.deleteThread(alice, thread.id)).toBe(true);
    expect(await store.list(summit, null)).toEqual([]);
    expect(await store.deleteReply(bob, reply!.id)).toBe(false);
  });

  it("lets only the author delete a reply, even on their own thread", async () => {
    const store = memoryThreadStore(tickingClock());
    const thread = await store.createThread(alice, summit, { title: "Mold", body: "." });
    const reply = await store.addReply(bob, thread.id, "Same.");

    expect(await store.deleteReply(alice, reply!.id)).toBe(false);
    expect(await store.deleteReply(bob, reply!.id)).toBe(true);
    expect((await store.list(summit, null))[0].replies).toEqual([]);
  });

  it("refuses a reply to a thread that does not exist", async () => {
    const store = memoryThreadStore(tickingClock());
    expect(await store.addReply(alice, crypto.randomUUID(), "hello?")).toBeNull();
  });

  it("does not mix listings that share a display address but not a key", async () => {
    const store = memoryThreadStore(tickingClock());
    const fake: ListingRef = { key: "999 nowhere rd", displayAddress: summit.displayAddress };
    await store.createThread(alice, fake, { title: "x", body: "." });
    expect(await store.list(summit, null)).toEqual([]);
  });
});
