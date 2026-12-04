import { describe, expect, it } from "vitest";
import type { ReplyView, ThreadView } from "@/domain/threads";
import {
  authorLabel,
  countLabel,
  draftErrorText,
  withoutReply,
  withoutThread,
  withReply,
  withThread,
} from "./threadFeed";

function thread(id: string, replies: ReplyView[] = []): ThreadView {
  return { id, title: id, body: ".", createdAt: "2026-11-18T12:00:00Z", mine: false, replies };
}

function reply(id: string, threadId: string): ReplyView {
  return { id, threadId, body: id, createdAt: "2026-11-18T12:00:00Z", mine: true };
}

describe("thread feed updates", () => {
  it("puts a new thread on top without duplicating it", () => {
    const feed = [thread("a"), thread("b")];
    expect(withThread(feed, thread("c")).map((t) => t.id)).toEqual(["c", "a", "b"]);
    expect(withThread(feed, thread("b")).map((t) => t.id)).toEqual(["b", "a"]);
  });

  it("appends a reply to its own thread only", () => {
    const feed = [thread("a", [reply("r1", "a")]), thread("b")];
    const next = withReply(feed, reply("r2", "a"));
    expect(next[0].replies.map((r) => r.id)).toEqual(["r1", "r2"]);
    expect(next[1]).toBe(feed[1]);
    expect(feed[0].replies).toHaveLength(1);
  });

  it("removes threads and replies by id", () => {
    const feed = [thread("a", [reply("r1", "a"), reply("r2", "a")]), thread("b")];
    expect(withoutThread(feed, "a").map((t) => t.id)).toEqual(["b"]);
    expect(withoutReply(feed, "r1")[0].replies.map((r) => r.id)).toEqual(["r2"]);
    expect(withoutReply(feed, "missing")).toEqual(feed);
  });
});

describe("labels", () => {
  it("names authors without identifying them", () => {
    expect(authorLabel(true)).toBe("You");
    expect(authorLabel(false)).toBe("Tenant");
  });

  it("pluralizes counts", () => {
    expect(countLabel(1, "reply", "replies")).toBe("1 reply");
    expect(countLabel(0, "reply", "replies")).toBe("0 replies");
  });

  it("explains each draft problem", () => {
    expect(draftErrorText({ address: "unrecognized", title: "missing", body: "too_long" })).toEqual([
      "Enter a street address with a house number, like 2115 Summit St.",
      "Add a title.",
      "Keep it under 4000 characters.",
    ]);
    expect(draftErrorText({})).toEqual([]);
  });
});
