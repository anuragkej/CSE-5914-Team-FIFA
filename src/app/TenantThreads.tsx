"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { relativeTime } from "@/app/format";
import {
  addReplyAction,
  createThreadAction,
  deleteReplyAction,
  deleteThreadAction,
  listThreadsAction,
} from "@/app/threadActions";
import {
  authorLabel,
  countLabel,
  draftErrorText,
  FAILURE_TEXT,
  withoutReply,
  withoutThread,
  withReply,
  withThread,
} from "@/app/threadFeed";
import { BODY_MAX, listingRef, TITLE_MAX, type ListingRef, type ReplyView, type ThreadView } from "@/domain/threads";

type Feed =
  | { kind: "loading" }
  | { kind: "ready"; listing: ListingRef; threads: ThreadView[]; signedIn: boolean }
  | { kind: "unavailable" };

const POSTING_NOTE = "Share your own experience. Don't post names, phone numbers or unit numbers.";

/** Threads about the building at `address`. With no usable address, asks for one first. */
export function TenantThreads({ address }: { address: string | null }) {
  const extracted = listingRef(address) ? address : null;
  const [chosen, setChosen] = useState<string | null>(extracted);

  if (!chosen) {
    return (
      <AddressPrompt
        reason={extracted ? "Look up a different building." : "We couldn't find a street address in this lease."}
        onPick={setChosen}
        onCancel={extracted ? () => setChosen(extracted) : undefined}
      />
    );
  }
  return <ThreadFeed key={chosen} address={chosen} onChangeAddress={() => setChosen(null)} />;
}

function AddressPrompt({
  reason,
  onPick,
  onCancel,
}: {
  reason: string;
  onPick: (address: string) => void;
  onCancel?: () => void;
}) {
  const [value, setValue] = useState("");
  const [error, setError] = useState(false);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!listingRef(value)) {
      setError(true);
      return;
    }
    onPick(value);
  }

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-border bg-white p-6">
      <p className="text-muted-foreground">{reason}</p>
      <form onSubmit={submit} className="flex flex-wrap items-start gap-2">
        <label htmlFor="threads-address" className="sr-only">
          Street address
        </label>
        <Input
          id="threads-address"
          value={value}
          placeholder="2115 Summit St"
          aria-invalid={error || undefined}
          aria-describedby={error ? "threads-address-error" : undefined}
          onChange={(event) => {
            setValue(event.target.value);
            setError(false);
          }}
          className="max-w-sm"
        />
        <Button type="submit">Find threads</Button>
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </form>
      {error && (
        <p id="threads-address-error" className="text-sm text-destructive">
          {draftErrorText({ address: "unrecognized" })[0]}
        </p>
      )}
    </section>
  );
}

function ThreadFeed({ address, onChangeAddress }: { address: string; onChangeAddress: () => void }) {
  const [feed, setFeed] = useState<Feed>({ kind: "loading" });
  const [composing, setComposing] = useState(false);
  const [now] = useState(() => new Date());

  useEffect(() => {
    let cancel = false;
    listThreadsAction(address)
      .catch(() => ({ kind: "unavailable" }) as const)
      .then((result) => {
        if (cancel) return;
        setFeed(
          result.kind === "list"
            ? { kind: "ready", listing: result.listing, threads: result.threads, signedIn: result.signedIn }
            : { kind: "unavailable" },
        );
      });
    return () => {
      cancel = true;
    };
  }, [address]);

  if (feed.kind === "loading") return <p className="text-muted-foreground">Loading threads…</p>;
  if (feed.kind === "unavailable") {
    return <p className="text-destructive">Could not load threads for this building. Refresh to try again.</p>;
  }

  const update = (change: (threads: ThreadView[]) => ThreadView[]) =>
    setFeed((current) => (current.kind === "ready" ? { ...current, threads: change(current.threads) } : current));

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        {feed.listing.displayAddress} ·{" "}
        <button type="button" onClick={onChangeAddress} className="text-primary">
          Not this building?
        </button>
      </p>

      <section className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-white px-6 py-4">
        <p className="text-sm text-muted-foreground">
          {countLabel(feed.threads.length, "thread", "threads")} · posts are anonymous
        </p>
        <div className="ml-auto">
          {feed.signedIn ? (
            !composing && <Button onClick={() => setComposing(true)}>Start a thread</Button>
          ) : (
            <SignInLine />
          )}
        </div>
      </section>

      {composing && (
        <NewThreadForm
          address={address}
          onCancel={() => setComposing(false)}
          onCreated={(thread) => {
            update((threads) => withThread(threads, thread));
            setComposing(false);
          }}
        />
      )}

      {feed.threads.length === 0 ? (
        <p className="text-muted-foreground">No one has started a thread about this building yet.</p>
      ) : (
        <Accordion multiple className="gap-3">
          {feed.threads.map((thread) => (
            <ThreadItem
              key={thread.id}
              thread={thread}
              now={now}
              signedIn={feed.signedIn}
              onReply={(reply) => update((threads) => withReply(threads, reply))}
              onDeleteReply={(replyId) => update((threads) => withoutReply(threads, replyId))}
              onDelete={() => update((threads) => withoutThread(threads, thread.id))}
            />
          ))}
        </Accordion>
      )}
    </div>
  );
}

function SignInLine() {
  return (
    <p className="text-sm text-muted-foreground">
      <Link href="/login" className="text-primary">
        Log in
      </Link>{" "}
      to post or reply.
    </p>
  );
}

function NewThreadForm({
  address,
  onCancel,
  onCreated,
}: {
  address: string;
  onCancel: () => void;
  onCreated: (thread: ThreadView) => void;
}) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [pending, setPending] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    try {
      const result = await createThreadAction({ address, title, body });
      switch (result.kind) {
        case "created":
          onCreated(result.thread);
          return;
        case "invalid":
          setProblems(draftErrorText(result.errors));
          return;
        default:
          setProblems([FAILURE_TEXT[result.kind]]);
      }
    } catch {
      setProblems([FAILURE_TEXT.unavailable]);
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-xl border border-border bg-white p-6">
      <p className="text-sm text-muted-foreground">{POSTING_NOTE}</p>
      <div className="flex flex-col gap-1">
        <label htmlFor="thread-title" className="text-sm font-medium">
          Title
        </label>
        <Input id="thread-title" value={title} maxLength={TITLE_MAX} onChange={(e) => setTitle(e.target.value)} />
        <Counter used={title.length} max={TITLE_MAX} />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="thread-body" className="text-sm font-medium">
          What happened?
        </label>
        <Textarea id="thread-body" value={body} maxLength={BODY_MAX} rows={4} onChange={(e) => setBody(e.target.value)} />
        <Counter used={body.length} max={BODY_MAX} />
      </div>
      <Problems lines={problems} />
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Posting" : "Post thread"}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel} disabled={pending}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function ThreadItem({
  thread,
  now,
  signedIn,
  onReply,
  onDeleteReply,
  onDelete,
}: {
  thread: ThreadView;
  now: Date;
  signedIn: boolean;
  onReply: (reply: ReplyView) => void;
  onDeleteReply: (replyId: string) => void;
  onDelete: () => void;
}) {
  return (
    <AccordionItem value={thread.id} className="rounded-xl border border-border bg-white px-6 not-last:border-b">
      <AccordionTrigger className="py-4 hover:no-underline">
        <span className="flex flex-col gap-1">
          <span className="text-base font-semibold">{thread.title}</span>
          <span className="text-sm font-normal text-muted-foreground">
            {authorLabel(thread.mine)} · {relativeTime(thread.createdAt, now)} ·{" "}
            {countLabel(thread.replies.length, "reply", "replies")}
          </span>
        </span>
      </AccordionTrigger>
      <AccordionContent className="flex flex-col gap-4 pb-6">
        <p className="whitespace-pre-wrap text-base">{thread.body}</p>
        {thread.mine && (
          <DeleteControl
            prompt="Delete this thread and its replies?"
            remove={() => deleteThreadAction(thread.id)}
            onDeleted={onDelete}
          />
        )}
        {thread.replies.length > 0 && (
          <ol className="flex flex-col gap-3 border-l-2 border-border pl-4">
            {thread.replies.map((reply) => (
              <li key={reply.id} className="flex flex-col gap-1">
                <p className="text-sm text-muted-foreground">
                  {authorLabel(reply.mine)} · {relativeTime(reply.createdAt, now)}
                </p>
                <p className="whitespace-pre-wrap">{reply.body}</p>
                {reply.mine && (
                  <DeleteControl
                    prompt="Delete this reply?"
                    remove={() => deleteReplyAction(reply.id)}
                    onDeleted={() => onDeleteReply(reply.id)}
                  />
                )}
              </li>
            ))}
          </ol>
        )}
        {signedIn ? <ReplyForm threadId={thread.id} onReply={onReply} /> : <SignInLine />}
      </AccordionContent>
    </AccordionItem>
  );
}

function ReplyForm({ threadId, onReply }: { threadId: string; onReply: (reply: ReplyView) => void }) {
  const [body, setBody] = useState("");
  const [pending, setPending] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const fieldId = `reply-${threadId}`;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    try {
      const result = await addReplyAction({ threadId, body });
      switch (result.kind) {
        case "created":
          onReply(result.reply);
          setBody("");
          setProblems([]);
          return;
        case "invalid":
          setProblems(draftErrorText(result.errors));
          return;
        case "not_found":
          setProblems([FAILURE_TEXT.thread_gone]);
          return;
        default:
          setProblems([FAILURE_TEXT[result.kind]]);
      }
    } catch {
      setProblems([FAILURE_TEXT.unavailable]);
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <label htmlFor={fieldId} className="sr-only">
        Write a reply
      </label>
      <div className="flex items-start gap-2">
        <Textarea
          id={fieldId}
          value={body}
          maxLength={BODY_MAX}
          placeholder="Write a reply…"
          onChange={(e) => setBody(e.target.value)}
        />
        <Button type="submit" variant="outline" disabled={pending}>
          {pending ? "Sending" : "Reply"}
        </Button>
      </div>
      {body.length > BODY_MAX * 0.9 && <Counter used={body.length} max={BODY_MAX} />}
      <Problems lines={problems} />
    </form>
  );
}

function DeleteControl({
  prompt,
  remove,
  onDeleted,
}: {
  prompt: string;
  remove: () => Promise<{ kind: string }>;
  onDeleted: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function confirm() {
    setPending(true);
    try {
      const result = await remove();
      // A post that is already gone is gone either way; drop it from the list.
      if (result.kind === "deleted" || result.kind === "not_found") {
        onDeleted();
        return;
      }
      setProblem(result.kind === "signed_out" ? FAILURE_TEXT.signed_out : FAILURE_TEXT.unavailable);
    } catch {
      setProblem(FAILURE_TEXT.unavailable);
    } finally {
      setPending(false);
    }
  }

  if (!confirming) {
    return (
      <div>
        <Button type="button" variant="ghost" size="sm" onClick={() => setConfirming(true)}>
          Delete
        </Button>
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm" role="group" aria-label="Confirm delete">
      <span>{prompt}</span>
      <Button type="button" variant="destructive" size="sm" disabled={pending} onClick={() => void confirm()}>
        {pending ? "Deleting" : "Yes, delete"}
      </Button>
      <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={() => setConfirming(false)}>
        Cancel
      </Button>
      {problem && <span className="text-destructive">{problem}</span>}
    </div>
  );
}

function Counter({ used, max }: { used: number; max: number }) {
  return (
    <p className={used > max * 0.9 ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
      {used} / {max}
    </p>
  );
}

function Problems({ lines }: { lines: string[] }) {
  if (lines.length === 0) return null;
  return (
    <ul role="alert" className="text-sm text-destructive">
      {lines.map((line) => (
        <li key={line}>{line}</li>
      ))}
    </ul>
  );
}

/** One-line card for Overview that links to the threads tab. */
export function ThreadsTeaser({ address }: { address: string | null }) {
  const [count, setCount] = useState<number | null | "error">(null);
  const usable = listingRef(address) !== null;

  useEffect(() => {
    if (!usable) return;
    let cancel = false;
    listThreadsAction(address)
      .then((result) => {
        if (!cancel) setCount(result.kind === "list" ? result.threads.length : "error");
      })
      .catch(() => {
        if (!cancel) setCount("error");
      });
    return () => {
      cancel = true;
    };
  }, [address, usable]);

  const value = !usable
    ? "Find a building"
    : count === null
      ? "…"
      : count === "error"
        ? "—"
        : countLabel(count, "conversation", "conversations");

  return (
    <Link href="/analysis/threads" className="flex flex-col gap-2 rounded-xl border border-border bg-white p-6">
      <p className="font-mono text-xs text-muted-foreground">TENANT THREADS</p>
      <p className="font-heading text-3xl">{value}</p>
      <p className="text-sm text-muted-foreground">About this building, from tenants →</p>
    </Link>
  );
}
