import { createServerClient, type CookieMethodsServer } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { createAuth, type Auth, type AuthClient } from "@/domain/auth";
import { devAuthClient, devAuthEnabled } from "./devAuth";
import {
  isAnalysis,
  memoryAnalysisStore,
  persistedAnalysis,
  type AnalysisStorage,
  type AnalysisStore,
  type SavedAnalysisRecord,
} from "@/domain/savedAnalyses";
import {
  memoryThreadStore,
  RateLimited,
  THREADS_PER_LISTING,
  type ListingRef,
  type ReplyView,
  type ThreadStorage,
  type ThreadStore,
  type ThreadView,
} from "@/domain/threads";
import type { Analysis } from "@/domain/types";

const URL_NAME = "NEXT_PUBLIC_SUPABASE_URL";
const KEY_NAME = "NEXT_PUBLIC_SUPABASE_ANON_KEY";
const AUTH_TIMEOUT_MS = 3000;

type SupabaseEnv =
  | { kind: "configured"; url: string; anonKey: string }
  | { kind: "missing"; names: readonly string[] };

export async function requestAuth(): Promise<Auth> {
  const cookies = await requestCookieMethods();
  return createAuth(devAuthEnabled() ? devAuthClient(cookies) : supabaseAuthClient(cookies));
}

async function requestCookieMethods(): Promise<CookieMethodsServer> {
  const jar = await cookies();
  return {
    getAll: () => jar.getAll(),
    setAll(toSet) {
      try {
        for (const { name, value, options } of toSet)
          jar.set(name, value, options);
      } catch {
        // Server Components cannot write cookies. refreshSession already rotated them.
      }
    },
  };
}

export async function refreshSession(
  request: NextRequest,
): Promise<NextResponse> {
  if (devAuthEnabled() || env().kind === "missing") return NextResponse.next({ request });

  let response = NextResponse.next({ request });
  const auth = createAuth(
    supabaseAuthClient({
      getAll: () => request.cookies.getAll(),
      setAll(toSet, headers) {
        for (const { name, value } of toSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of toSet)
          response.cookies.set(name, value, options);
        // Supabase sends Cache-Control on the first write so a CDN cannot store the Set-Cookie response.
        for (const [key, value] of Object.entries(headers))
          response.headers.set(key, value);
      },
    }),
  );
  await auth.session();
  return response;
}

function env(): SupabaseEnv {
  return parseSupabaseEnv({
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  });
}

function parseSupabaseEnv(raw: {
  url: string | undefined;
  anonKey: string | undefined;
}): SupabaseEnv {
  const url = raw.url?.trim() ?? "";
  const anonKey = raw.anonKey?.trim() ?? "";
  const names: string[] = [];
  if (!httpUrl(url)) names.push(URL_NAME);
  if (!anonKeyToken(anonKey)) names.push(KEY_NAME);
  if (names.length > 0) return { kind: "missing", names };
  return { kind: "configured", url, anonKey };
}

function httpUrl(value: string): boolean {
  if (value.length === 0) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function anonKeyToken(value: string): boolean {
  return value.length > 0 && !/\s/.test(value);
}

function fetchWithTimeout(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const timeout = AbortSignal.timeout(AUTH_TIMEOUT_MS);
  return fetch(input, {
    ...init,
    signal: init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout,
  });
}

const notConfigured = {
  data: { user: null, session: null },
  error: {
    name: "AuthConfigError",
    message: "Supabase env is not set",
    code: "not_configured",
  },
};

const offlineClient: AuthClient = {
  signUp: async () => notConfigured,
  signInWithPassword: async () => notConfigured,
  resetPasswordForEmail: async () => notConfigured,
  signOut: async () => ({ error: null }),
  getClaims: async () => ({ data: null, error: null }),
};

function supabaseAuthClient(cookieMethods: CookieMethodsServer): AuthClient {
  const parsed = env();
  switch (parsed.kind) {
    case "configured":
      return createServerClient(parsed.url, parsed.anonKey, {
        cookies: cookieMethods,
        global: { fetch: fetchWithTimeout },
      }).auth;
    case "missing":
      return offlineClient;
    default: {
      const unreachable: never = parsed;
      return unreachable;
    }
  }
}

interface SavedAnalysisRow {
  id: string;
  created_at: string;
  analysis: unknown;
}

interface SavedAnalysisTable {
  insert(values: { user_id: string; analysis: Analysis }): {
    select(columns: "id, created_at, analysis"): {
      single(): Promise<{
        data: SavedAnalysisRow | null;
        error: { message: string } | null;
      }>;
    };
  };
  select(columns: "id, created_at, analysis"): {
    eq(
      column: "user_id",
      value: string,
    ): {
      order(
        column: "created_at",
        options: { ascending: boolean },
      ): Promise<{
        data: SavedAnalysisRow[] | null;
        error: { message: string } | null;
      }>;
    };
  };
}

/** Only for LEASELENS_DEV_AUTH. Real accounts never fall back to memory. */
const devMemory = memoryAnalysisStore();

export async function saveSignedInAnalysis(
  userId: string,
  analysis: Analysis,
): Promise<{ record: SavedAnalysisRecord; storage: AnalysisStorage }> {
  if (devAuthEnabled())
    return { record: await devMemory.save(userId, persistedAnalysis(analysis)), storage: "memory" };
  const remote = await remoteStore();
  if (!remote) throw new Error("Account storage is not configured.");
  return {
    record: await remote.save(userId, persistedAnalysis(analysis)),
    storage: "supabase",
  };
}
export async function listSignedInAnalyses(
  userId: string,
): Promise<{ records: SavedAnalysisRecord[]; storage: AnalysisStorage }> {
  if (devAuthEnabled()) return { records: await devMemory.list(userId), storage: "memory" };
  const remote = await remoteStore();
  if (!remote) throw new Error("Account storage is not configured.");
  return { records: await remote.list(userId), storage: "supabase" };
}

async function remoteStore(): Promise<AnalysisStore | null> {
  // Dev accounts are not in auth.users, so Supabase would reject their rows.
  if (devAuthEnabled()) return null;
  const parsed = env();
  switch (parsed.kind) {
    case "missing":
      return null;
    case "configured":
      return supabaseAnalysisStore(
        createServerClient(parsed.url, parsed.anonKey, {
          cookies: await requestCookieMethods(),
          global: { fetch: fetchWithTimeout },
        }) as unknown as { from(name: "saved_analyses"): SavedAnalysisTable },
      );
    default: {
      const unreachable: never = parsed;
      return unreachable;
    }
  }
}

function supabaseAnalysisStore(client: {
  from(name: "saved_analyses"): SavedAnalysisTable;
}): AnalysisStore {
  const table = client.from("saved_analyses");
  return {
    async save(userId, analysis) {
      const snapshot = persistedAnalysis(analysis);
      const { data, error } = await table
        .insert({ user_id: userId, analysis: snapshot })
        .select("id, created_at, analysis")
        .single();
      if (error || !data) throw new Error(error?.message ?? "save failed");
      const stored = isAnalysis(data.analysis)
        ? persistedAnalysis(data.analysis)
        : snapshot;
      return {
        id: data.id,
        userId,
        createdAt: data.created_at,
        analysis: stored,
      };
    },
    async list(userId) {
      const { data, error } = await table
        .select("id, created_at, analysis")
        .eq("user_id", userId)
        .order("created_at", { ascending: false });
      if (error || !data) throw new Error(error?.message ?? "list failed");
      return data.flatMap((row) => {
        if (!isAnalysis(row.analysis)) return [];
        return [
          {
            id: row.id,
            userId,
            createdAt: row.created_at,
            analysis: persistedAnalysis(row.analysis),
          },
        ];
      });
    },
  };
}

/**
 * A request-scoped Supabase client that carries the signed-in student's cookies,
 * so RLS sees auth.uid(). Returns null when the Supabase env vars are not set,
 * or under LEASELENS_DEV_AUTH (dev accounts are not in auth.users).
 */
export async function requestDataClient(): Promise<SupabaseClient | null> {
  if (devAuthEnabled()) return null;
  const parsed = env();
  switch (parsed.kind) {
    case "missing":
      return null;
    case "configured":
      return createServerClient(parsed.url, parsed.anonKey, {
        cookies: await requestCookieMethods(),
        global: { fetch: fetchWithTimeout },
      });
    default: {
      const unreachable: never = parsed;
      return unreachable;
    }
  }
}

const processThreads = memoryThreadStore();

/**
 * Supabase when configured, otherwise a process-local store. Unlike saved analyses, a failing remote is not
 * papered over with memory: a thread written to memory would vanish on the next read from Supabase.
 */
export async function requestThreadStore(): Promise<{ store: ThreadStore; storage: ThreadStorage }> {
  const client = await requestDataClient();
  return client ? { store: supabaseThreadStore(client), storage: "supabase" } : { store: processThreads, storage: "memory" };
}

type DbError = { code?: string; message: string } | null;

function failIfError(error: DbError, what: string): void {
  if (!error) return;
  if (error.code === "PT429") throw new RateLimited();
  throw new Error(`${what}: ${error.message}`);
}

function supabaseThreadStore(client: SupabaseClient): ThreadStore {
  async function buildingId(listing: ListingRef): Promise<string | null> {
    const { data, error } = await client.from("buildings").select("id").eq("address_key", listing.key).maybeSingle();
    failIfError(error, "building lookup failed");
    const row = data as { id?: unknown } | null;
    return typeof row?.id === "string" ? row.id : null;
  }

  async function ensureBuilding(listing: ListingRef): Promise<string> {
    const existing = await buildingId(listing);
    if (existing) return existing;
    const { error } = await client
      .from("buildings")
      .upsert(
        { address_key: listing.key, display_address: listing.displayAddress },
        { onConflict: "address_key", ignoreDuplicates: true },
      );
    failIfError(error, "building insert failed");
    const created = await buildingId(listing);
    if (!created) throw new Error("building insert failed: row not visible");
    return created;
  }

  async function threadFeed(column: "building_id" | "id", value: string, limit: number): Promise<ThreadRow[]> {
    const { data, error } = await client
      .from("building_thread_feed")
      .select("id, title, body, created_at, mine")
      .eq(column, value)
      .order("created_at", { ascending: false })
      .limit(limit);
    failIfError(error, "thread read failed");
    return ((data ?? []) as unknown[]).filter(isThreadRow);
  }

  async function replyFeed(threadIds: string[]): Promise<ReplyView[]> {
    if (threadIds.length === 0) return [];
    const { data, error } = await client
      .from("building_reply_feed")
      .select("id, thread_id, body, created_at, mine")
      .in("thread_id", threadIds)
      .order("created_at", { ascending: true });
    failIfError(error, "reply read failed");
    return ((data ?? []) as unknown[]).filter(isReplyRow).map(replyView);
  }

  async function withReplies(rows: ThreadRow[]): Promise<ThreadView[]> {
    const replies = await replyFeed(rows.map((row) => row.id));
    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      body: row.body,
      createdAt: row.created_at,
      mine: row.mine,
      replies: replies.filter((reply) => reply.threadId === row.id),
    }));
  }

  async function deleteOwn(table: "building_threads" | "building_replies", id: string): Promise<boolean> {
    // RLS limits the delete to the caller's rows, so another author's id deletes nothing.
    const { data, error } = await client.from(table).delete().eq("id", id).select("id");
    failIfError(error, "delete failed");
    return Array.isArray(data) && data.length > 0;
  }

  return {
    async list(listing) {
      const id = await buildingId(listing);
      if (!id) return [];
      return withReplies(await threadFeed("building_id", id, THREADS_PER_LISTING));
    },
    async createThread(author, listing, draft) {
      const building_id = await ensureBuilding(listing);
      const { data, error } = await client
        .from("building_threads")
        .insert({ building_id, author_id: author, title: draft.title, body: draft.body })
        .select("id")
        .single();
      failIfError(error, "thread insert failed");
      const id = (data as { id?: unknown } | null)?.id;
      if (typeof id !== "string") throw new Error("thread insert failed: no id");
      const [row] = await threadFeed("id", id, 1);
      if (!row) throw new Error("thread insert failed: row not visible");
      return { id: row.id, title: row.title, body: row.body, createdAt: row.created_at, mine: true, replies: [] };
    },
    deleteThread: (_author, threadId) => deleteOwn("building_threads", threadId),
    async addReply(author, threadId, body) {
      const [thread] = await threadFeed("id", threadId, 1);
      if (!thread) return null;
      const { data, error } = await client
        .from("building_replies")
        .insert({ thread_id: threadId, author_id: author, body })
        .select("id")
        .single();
      failIfError(error, "reply insert failed");
      const id = (data as { id?: unknown } | null)?.id;
      if (typeof id !== "string") throw new Error("reply insert failed: no id");
      const { data: rows, error: readError } = await client
        .from("building_reply_feed")
        .select("id, thread_id, body, created_at, mine")
        .eq("id", id)
        .limit(1);
      failIfError(readError, "reply read failed");
      const row = ((rows ?? []) as unknown[]).find(isReplyRow);
      if (!row) throw new Error("reply insert failed: row not visible");
      return { ...replyView(row), mine: true };
    },
    deleteReply: (_author, replyId) => deleteOwn("building_replies", replyId),
  };
}

interface ThreadRow {
  id: string;
  title: string;
  body: string;
  created_at: string;
  mine: boolean;
}

interface ReplyRow {
  id: string;
  thread_id: string;
  body: string;
  created_at: string;
  mine: boolean;
}

function isThreadRow(value: unknown): value is ThreadRow {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.id === "string" &&
    typeof row.title === "string" &&
    typeof row.body === "string" &&
    typeof row.created_at === "string" &&
    typeof row.mine === "boolean"
  );
}

function isReplyRow(value: unknown): value is ReplyRow {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.id === "string" &&
    typeof row.thread_id === "string" &&
    typeof row.body === "string" &&
    typeof row.created_at === "string" &&
    typeof row.mine === "boolean"
  );
}

function replyView(row: ReplyRow): ReplyView {
  return { id: row.id, threadId: row.thread_id, body: row.body, createdAt: row.created_at, mine: row.mine };
}
