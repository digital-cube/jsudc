// The example's backend in miniature, for the app's screens under Jest: the three mailbox
// collections scoped to the demo user of `x-demo-user` (none: "not signed in"), `companies`
// unscoped, the two host actions of @jsudc/shared, the messages' `onMutate` audit, the source's
// search (by rank, no total) and the change feed, announced only to the owner's stream.

import { jest } from "@jest/globals";
import {
  type DescribeResponse,
  evaluateFilter,
  type FilterNode,
  type Row,
  SchemaDocSchema,
  type SortKey,
  ViewConfigSchema,
} from "@jsudc/core";
import { UdcClient } from "@jsudc/core/client";
import type { UdcStorage } from "@jsudc/react/headless";
import { createRendererRegistry, UdcProvider, type UdcThemeProp } from "@jsudc/react-native";
import { cardsRenderer } from "@jsudc/react-native/cards";
import { tableRenderer } from "@jsudc/react-native/table";
import { EXAMPLE_MESSAGES } from "@jsudc/shared/messages";
import { QueryClient } from "@tanstack/react-query";
import { render } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { EXAMPLE_CELLS } from "../../src/cells";
import { demoUserHeaders } from "../../src/session";

export interface Call {
  action: string;
  body: Record<string, unknown>;
  user: string | null;
}

export const USERS = ["ana", "marko"] as const;

/** A valid UUID per user and folder (the host action's `folder_id` is `z.uuid()`). */
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const FOLDER_DEFS = [
  { role: "inbox", name: "Inbox", count: 12 },
  { role: "sent", name: "Sent", count: 6 },
  { role: "archive", name: "Archive", count: 60 },
  { role: "newsletters", name: "Newsletters", count: 300 },
  { role: "custom", name: "", count: 7 },
] as const;
const CUSTOM: Record<string, string> = { ana: "Projects", marko: "Travel" };

const DAY = 86_400_000;
const NOW = Date.parse("2026-10-27T09:00:00Z");

export interface MailWorld {
  folders: Row[];
  messages: Row[];
  audit: Row[];
  companies: Row[];
}

/** Each user's folders and messages: newest first is the Inbox's welcome message. */
export function mailWorld(sizes: Partial<Record<string, number>> = {}): MailWorld {
  const folders: Row[] = [];
  const messages: Row[] = [];
  let n = 0;
  USERS.forEach((user, u) => {
    FOLDER_DEFS.forEach((def, i) => {
      const id = uuid(u * 100 + i + 1);
      const name = def.role === "custom" ? (CUSTOM[user] ?? "Custom") : def.name;
      folders.push({ __meta: { id, version: 1 }, owner: user, role: def.role, name, position: i });
      const count = sizes[def.role] ?? def.count;
      for (let k = 0; k < count; k++) {
        n++;
        const first = def.role === "inbox" && k === 0;
        const title =
          def.role === "newsletters" ? `Weekly digest #${count - k}` : `${name} message ${k + 1}`;
        messages.push({
          __meta: { id: `${user}-m${n}`, version: 1 },
          owner: user,
          folder_id: id,
          folder_name: name,
          subject: first
            ? `Welcome to the jsudc mailbox, ${user[0]?.toUpperCase()}${user.slice(1)}`
            : k === 3 && def.role === "inbox"
              ? "Your invoices for October"
              : title,
          sender_name: first ? "jsudc" : `Sender ${k + 1}`,
          sender_email: `sender${k + 1}@example.com`,
          preview: k === 5 && def.role === "inbox" ? "the invoices are attached" : "",
          body: `Body of ${title}`,
          seen: k % 2 === 1,
          received_at: new Date(NOW - k * DAY - i * 3_600_000).toISOString(),
          size_bytes: 1000 + k,
        });
      }
    });
  });
  const companies = Array.from({ length: 6 }, (_, i) => ({
    __meta: { id: `c${i + 1}`, version: 1 },
    name: `company ${i + 1}`,
    city: "Beograd",
  }));
  return { folders, messages, audit: [], companies };
}

const CAPS = {
  mutate: true,
  mutate_many: true,
  subscribe: false,
  changes: true,
  total_count: true,
  schema_edit: false,
  config_edit: false,
  reindex: false,
  tree_reparent: false,
  source_yaml: false,
  supported_filter_ops: [],
};

function describeOf(
  collection: string,
  fields: Record<string, unknown>,
  view: Record<string, unknown>,
  caps: Record<string, unknown> = {},
): DescribeResponse {
  return {
    collection,
    capabilities: { ...CAPS, ...caps },
    schema: SchemaDocSchema.parse({ version: "v1", fields }),
    view: ViewConfigSchema.parse({
      available_renderers: ["table", "cards"],
      default_renderer: "table",
      pagination: "infinite",
      page_size_default: 50,
      ...view,
    }),
    filterable: { fields: [] },
  } as unknown as DescribeResponse;
}

/** `backend/collections/mail_messages/view.yaml`, as describe answers it. */
const MESSAGES_DESCRIBE = describeOf(
  "mail_messages",
  {
    seen: { type: "bool" },
    sender_name: { type: "string" },
    subject: { type: "string" },
    received_at: { type: "datetime" },
    folder_name: { type: "string" },
    size_bytes: { type: "integer" },
    sender_email: { type: "string" },
    preview: { type: "string" },
    folder_id: { type: "string" },
    body: { type: "text" },
  },
  {
    default_sort: [{ field: "received_at", dir: "desc" }],
    columns: [
      { field: "seen", render: "unread_dot", pin: "left", width: 78, align: "center" },
      { field: "sender_name", pin: "left", width: 190 },
      { field: "subject", width: 340 },
      { field: "received_at", width: 130, transform: "date_format:DD.MM. HH:mm" },
      { field: "folder_name", width: 110, color: "muted" },
      { field: "size_bytes", render: "bytes", align: "right", width: 90, color: "muted" },
      { field: "sender_email", hidden: true },
      { field: "preview", hidden: true },
      { field: "folder_id", hidden: true },
      { field: "body", hidden: true },
    ],
    card_options: {
      title_field: "subject",
      subtitle_field: "sender_name",
      meta_fields: ["seen", "received_at"],
    },
    search: { fields: ["subject", "sender_name", "sender_email", "preview"] },
    filters: [{ field: "seen", kind: "bool", label: "Seen" }],
    multiselect: true,
    bulk_actions: [
      { kind: "mark_read", label: "Mark read", icon: "lucide:mail-open", set: { seen: true } },
      { kind: "mark_unread", label: "Mark unread", icon: "lucide:mail", set: { seen: false } },
      { kind: "archive", label: "Archive", icon: "lucide:archive" },
    ],
  },
  { total_count: false, search: "source" },
);

const FOLDERS_DESCRIBE = describeOf(
  "mail_folders",
  {
    name: { type: "string" },
    role: { type: "string" },
    position: { type: "integer" },
    unread_count: { type: "integer" },
  },
  { columns: [{ field: "name" }] },
);

const AUDIT_DESCRIBE = describeOf(
  "mail_audit",
  {
    message_id: { type: "string" },
    op: { type: "string" },
    changes: { type: "json" },
    at: { type: "datetime" },
  },
  { columns: [{ field: "op" }] },
);

const COMPANIES_DESCRIBE = describeOf(
  "companies",
  { name: { type: "string" }, city: { type: "string" } },
  {
    default_renderer: "cards",
    columns: [{ field: "name" }, { field: "city" }],
    card_options: { title_field: "name", subtitle_field: "city" },
  },
  { changes: false },
);

const SCOPED = ["mail_folders", "mail_messages", "mail_audit"];

function sortRows(rows: Row[], sort: SortKey[] | undefined): Row[] {
  if (!sort?.length) return rows;
  return [...rows].sort((a, b) => {
    for (const k of sort) {
      const x = a[k.field] as number | string;
      const y = b[k.field] as number | string;
      if (x === y) continue;
      const lt = x < y ? -1 : 1;
      return (k.dir ?? "asc") === "desc" ? -lt : lt;
    }
    return 0;
  });
}

/** The source's search: every word in subject, sender or preview; by rank (hits), then newest. */
function searchRows(rows: Row[], text: string): Row[] {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  const hay = (r: Row) =>
    `${r.subject} ${r.sender_name} ${r.sender_email} ${r.preview}`.toLowerCase();
  const rank = (r: Row) => words.reduce((n, w) => n + (hay(r).split(w).length - 1), 0);
  const subjectHit = (r: Row) =>
    words.some((w) => String(r.subject).toLowerCase().includes(w)) ? 1 : 0;
  return rows
    .filter((r) => words.every((w) => hay(r).includes(w.replace(/s$/, ""))))
    .sort((a, b) => subjectHit(b) - subjectHit(a) || rank(b) - rank(a));
}

const json = (action: string, ok: boolean, payload: unknown) =>
  new Response(JSON.stringify({ kind: `udc.${action}.${ok ? "ok" : "err"}`, id: "", payload }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });

function headerOf(init: RequestInit | undefined, name: string): string | null {
  const h = init?.headers;
  if (!h) return null;
  if (h instanceof Headers) return h.get(name);
  if (Array.isArray(h)) return h.find(([k]) => k.toLowerCase() === name)?.[1] ?? null;
  const rec = h as Record<string, string>;
  return rec[name] ?? rec[Object.keys(rec).find((k) => k.toLowerCase() === name) ?? ""] ?? null;
}

export function mailServer(world: MailWorld = mailWorld()) {
  const calls: Call[] = [];
  const streams = new Map<ReadableStreamDefaultController<Uint8Array>, string | null>();
  const encoder = new TextEncoder();
  let incoming = 0;
  let audits = 0;

  const scoped = (collection: string, user: string | null): Row[] => {
    const all =
      collection === "mail_folders"
        ? world.folders.map((f) => ({
            ...f,
            unread_count: world.messages.filter(
              (m) => m.folder_id === f.__meta.id && m.seen === false,
            ).length,
          }))
        : collection === "mail_messages"
          ? world.messages
          : collection === "mail_audit"
            ? world.audit
            : world.companies;
    return SCOPED.includes(collection) ? all.filter((r) => r.owner === user) : all;
  };

  /** Push a change of `collection` down the streams of `user` (the feed's scope). */
  const emit = (collection: string, user: string | null, op = "update") => {
    const data = `event: change\ndata: ${JSON.stringify({ collection, op })}\n\n`;
    for (const [c, owner] of streams) if (owner === user) c.enqueue(encoder.encode(data));
  };

  const audit = (user: string, message: Row, changes: Record<string, unknown>) => {
    world.audit.push({
      __meta: { id: `a${++audits}`, version: 1 },
      owner: user,
      message_id: message.__meta.id,
      op: "update",
      changes,
      at: new Date(NOW + audits * 1000).toISOString(),
    });
  };

  const update = (user: string, at: number, row: Record<string, unknown>) => {
    const current = world.messages[at] as Row;
    const next = {
      ...current,
      ...row,
      __meta: { ...current.__meta, version: current.__meta.version + 1 },
    } as Row;
    world.messages[at] = next;
    audit(user, next, row);
    return next;
  };

  const fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const action = (url.split("/udc/")[1] ?? "").split("?")[0] ?? "";
    const user = headerOf(init, "x-demo-user");
    if (action === "changes") {
      calls.push({ action, body: {}, user });
      let ctl!: ReadableStreamDefaultController<Uint8Array>;
      const body = new ReadableStream<Uint8Array>({
        start(c) {
          ctl = c;
          streams.set(c, user);
          c.enqueue(encoder.encode('event: ready\ndata: {"collections":[]}\n\n'));
        },
        cancel() {
          streams.delete(ctl);
        },
      });
      init?.signal?.addEventListener("abort", () => {
        streams.delete(ctl);
        try {
          ctl.close();
        } catch {
          // Already closed.
        }
      });
      return new Response(body, { status: 200, headers: { "content-type": "text/event-stream" } });
    }
    const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
    calls.push({ action, body, user });
    const collection = String(
      body.collection ?? (action.startsWith("mail.") ? "mail_messages" : ""),
    );
    if (SCOPED.includes(collection) && !user) {
      return json(action, false, {
        code: "forbidden",
        message: "not signed in",
        details: { reason: "unauthenticated" },
      });
    }
    const me = user as string;
    if (action === "mail.move_to_folder") {
      const target = world.folders.find((f) => f.__meta.id === body.folder_id && f.owner === me);
      if (!target) return json(action, false, { code: "not_found", message: "no such folder" });
      const except = new Set((body.except_ids as string[] | undefined) ?? []);
      const ids = body.ids as string[] | undefined;
      let moved = 0;
      world.messages.forEach((m, i) => {
        if (m.owner !== me) return;
        const hit = ids
          ? ids.includes(m.__meta.id)
          : evaluateFilter(body.filter as FilterNode, m) && !except.has(m.__meta.id);
        if (!hit) return;
        update(me, i, { folder_id: target.__meta.id, folder_name: target.name });
        moved++;
      });
      emit("mail_messages", me);
      return json(action, true, { moved, failed: [] });
    }
    if (action === "mail.simulate_incoming") {
      const inbox = world.folders.find((f) => f.owner === me && f.role === "inbox") as Row;
      const id = `${me}-incoming-${++incoming}`;
      const subject = `Incoming message ${incoming}`;
      world.messages.push({
        __meta: { id, version: 1 },
        owner: me,
        folder_id: inbox.__meta.id,
        folder_name: inbox.name,
        subject,
        sender_name: "Someone",
        sender_email: "someone@example.com",
        preview: "",
        body: "",
        seen: false,
        received_at: new Date(NOW + incoming * 60_000).toISOString(),
        size_bytes: 1,
      });
      emit("mail_messages", me, "insert");
      return json(action, true, { id, folder_id: inbox.__meta.id, subject });
    }
    const describes: Record<string, DescribeResponse> = {
      mail_messages: MESSAGES_DESCRIBE,
      mail_folders: FOLDERS_DESCRIBE,
      mail_audit: AUDIT_DESCRIBE,
      companies: COMPANIES_DESCRIBE,
    };
    const describe = describes[collection];
    if (!describe) return json(action, false, { code: "not_found", message: "no such collection" });
    if (action === "describe") return json(action, true, describe);
    const rows = scoped(collection, user);
    if (action === "list") {
      const search = typeof body.search === "string" ? body.search : "";
      const filtered = rows.filter((r) => evaluateFilter(body.filter as FilterNode | undefined, r));
      const matched = search
        ? searchRows(filtered, search)
        : sortRows(filtered, body.sort as SortKey[] | undefined);
      const page = (body.page ?? {}) as { limit?: number; offset?: number; cursor?: string };
      const limit = page.limit ?? 50;
      const offset = page.offset ?? (page.cursor ? Number(page.cursor) : 0);
      const next = offset + limit < matched.length ? String(offset + limit) : null;
      return json(action, true, {
        rows: matched.slice(offset, offset + limit),
        next_cursor: next,
        ...(describe.capabilities.total_count === false
          ? { total: null }
          : { total: matched.length }),
      });
    }
    if (action === "read") {
      const row = rows.find((r) => r.__meta.id === body.id);
      if (!row) return json(action, false, { code: "not_found", message: "no such row" });
      return json(action, true, { row });
    }
    if (action === "mutate" && body.op === "update") {
      const at = world.messages.findIndex((r) => r.__meta.id === body.id && r.owner === me);
      const current = world.messages[at];
      if (!current) return json(action, false, { code: "not_found", message: "no such row" });
      if (
        typeof body.expected_version === "number" &&
        body.expected_version !== current.__meta.version
      ) {
        return json(action, false, { code: "version_conflict", message: "version mismatch" });
      }
      const next = update(me, at, body.row as Record<string, unknown>);
      emit("mail_messages", me);
      return json(action, true, { row: next });
    }
    if (action === "mutate_many") {
      const except = new Set((body.except_ids as string[] | undefined) ?? []);
      const ids = body.ids as string[] | undefined;
      let updated = 0;
      world.messages.forEach((m, i) => {
        if (m.owner !== me) return;
        const hit = ids
          ? ids.includes(m.__meta.id)
          : evaluateFilter(body.filter as FilterNode, m) && !except.has(m.__meta.id);
        if (!hit) return;
        update(me, i, body.row as Record<string, unknown>);
        updated++;
      });
      emit("mail_messages", me);
      return json(action, true, { updated, failed: [] });
    }
    throw new Error(`no fake for ${action}`);
  });

  return { fetch: fetch as unknown as typeof globalThis.fetch, calls, emit, world, streams };
}

export type MailServer = ReturnType<typeof mailServer>;

/** A synchronous storage (no hydration), its data open to the test. */
export function memoryStorage(initial: Record<string, string> = {}): UdcStorage & {
  data: Map<string, string>;
} {
  const data = new Map(Object.entries(initial));
  return {
    data,
    get: (k) => data.get(k) ?? null,
    set: (k, v) => {
      if (v === null) data.delete(k);
      else data.set(k, v);
    },
  } as UdcStorage & { data: Map<string, string> };
}

export const RENDERERS = createRendererRegistry(cardsRenderer, tableRenderer);

export function testQueryClient(opts: { onUnauthenticated?: () => void } = {}) {
  void opts;
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Number.POSITIVE_INFINITY },
      mutations: { gcTime: Number.POSITIVE_INFINITY },
    },
  });
}

/**
 * `ui` under the app's provider setup (app/_layout.tsx): the client sends the demo user of
 * src/session.ts on every request, the example's dictionary and cells, the change feed scoped
 * to the user.
 */
export async function renderApp(
  ui: ReactNode,
  server: MailServer,
  {
    storage = memoryStorage(),
    queryClient = testQueryClient(),
    theme,
    identity = "ana",
  }: {
    storage?: UdcStorage;
    queryClient?: QueryClient;
    theme?: UdcThemeProp;
    identity?: string;
  } = {},
) {
  const client = new UdcClient({
    httpUrl: "http://udc.test",
    fetch: server.fetch,
    headers: demoUserHeaders,
  });
  const wrap = (children: ReactNode, nextTheme: UdcThemeProp | undefined = theme) => (
    <UdcProvider
      client={client}
      queryClient={queryClient}
      renderers={RENDERERS}
      cells={EXAMPLE_CELLS}
      storage={storage}
      scheme="light"
      changes={{ identity }}
      i18n={{ messages: EXAMPLE_MESSAGES }}
      {...(nextTheme ? { theme: nextTheme } : {})}
    >
      {children}
    </UdcProvider>
  );
  const utils = await render(wrap(ui));
  /** Another `ui` (and theme) under the same provider: the client, cache and storage kept. */
  const rerenderApp = (next: ReactNode, nextTheme?: UdcThemeProp) =>
    utils.rerender(wrap(next, nextTheme));
  return { ...utils, rerenderApp, queryClient, storage };
}

export const callsOf = (s: MailServer, action: string) =>
  s.calls.filter((c) => c.action === action);
