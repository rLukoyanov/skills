// Code Changes Accordion — an OpenCode Desktop GUI plugin.
// Adds a stack of collapsible diff accordions under every completed assistant turn:
// one accordion per changed file, opened inline with ui.diffView.
// Data comes from GET /api/session/:id/diff?from=<user message id> (the turn's git patch).

const plugin = require("@opencode/plugin");
const ui = require("@opencode/ui");

const MAX_CACHED = 24;
const MAX_SYNCED_TURNS = 40;

module.exports = plugin.defineWindow((ctx) => {
  const Diff = ctx.GetService("Diff");
  const Server = ctx.GetService("Server");
  const Timeline = ctx.GetService("Timeline");
  const Sessions = ctx.GetService("Sessions");

  const changed = ctx.CreateSignal();

  // key = `${sessionId}:${assistantMessageId}`
  const cache = new Map();
  const order = [];
  const openFiles = new Map(); // key -> Set<filePath>

  function entryKey(sid, mid) {
    return `${sid}:${mid}`;
  }

  function closeEntry(entry) {
    if (!entry || !entry.docs) return;
    for (const doc of entry.docs) {
      try {
        doc.Close();
      } catch {}
    }
    entry.docs = [];
  }

  function prune() {
    while (order.length > MAX_CACHED) {
      const key = order.shift();
      const entry = cache.get(key);
      if (entry) {
        closeEntry(entry);
        cache.delete(key);
      }
      openFiles.delete(key);
    }
  }

  function fileList(body) {
    if (Array.isArray(body)) return body;
    if (body && Array.isArray(body.data)) return body.data;
    return [];
  }

  // Fallback for sessions outside a git worktree: collect file patches recorded
  // in edit/write tool metadata for the assistant steps of this turn.
  async function toolFiles(sid, mid) {
    const res = await Server.RequestAsync("GET", `/api/session/${Server.EncodeUri(sid)}/message?limit=50`);
    if (!res || !res.ok) return [];
    const messages = fileList(res.json);
    const idx = messages.findIndex((m) => m && m.id === mid);
    if (idx === -1) return [];
    const merged = new Map();
    for (let i = 0; i <= idx; i++) {
      const m = messages[i];
      if (!m || m.type !== "assistant" || !Array.isArray(m.content)) continue;
      for (const part of m.content) {
        if (!part || part.type !== "tool" || !part.state) continue;
        const list = part.state.metadata && part.state.metadata.files;
        if (!Array.isArray(list)) continue;
        for (const f of list) {
          if (!f || typeof f.file !== "string" || typeof f.patch !== "string" || f.patch.trim() === "") continue;
          const prev = merged.get(f.file);
          if (prev) {
            merged.set(f.file, {
              ...f,
              patch: `${prev.patch}\n${f.patch}`,
              additions:
                (typeof prev.additions === "number" ? prev.additions : 0) +
                (typeof f.additions === "number" ? f.additions : 0),
              deletions:
                (typeof prev.deletions === "number" ? prev.deletions : 0) +
                (typeof f.deletions === "number" ? f.deletions : 0),
            });
          } else {
            merged.set(f.file, f);
          }
        }
      }
    }
    return Array.from(merged.values());
  }

  function startFetch(sid, mid, userId, entry) {
    if (!Server.IsLive()) {
      entry.status = "offline";
      return;
    }
    task.spawn(async () => {
      try {
        const path = `/api/session/${Server.EncodeUri(sid)}/diff?from=${Server.EncodeUri(userId)}`;
        const res = await Server.RequestAsync("GET", path);
        if (!res || !res.ok) {
          throw new Error((res && (res.error || res.statusText)) || "request failed");
        }
        let files = fileList(res.json).filter(
          (f) => f && typeof f.file === "string" && typeof f.patch === "string" && f.patch.trim() !== "",
        );
        if (files.length === 0) {
          files = await toolFiles(sid, mid);
        }
        if (files.length === 0) {
          entry.status = "empty";
          changed.Fire();
          return;
        }
        const docs = [];
        const shown = [];
        for (const f of files) {
          try {
            docs.push(Diff.FromPatch(f.patch));
            shown.push(f);
          } catch {}
        }
        if (docs.length === 0) {
          entry.status = "empty";
          changed.Fire();
          return;
        }
        entry.files = shown;
        entry.docs = docs;
        entry.status = "ready";
      } catch (e) {
        entry.status = "error";
        entry.error = String((e && e.message) || e);
      }
      changed.Fire();
    });
  }

  function ensure(sid, mid, userId) {
    const key = entryKey(sid, mid);
    if (cache.has(key)) return;
    const entry = { status: "loading", files: [], docs: [], error: null };
    cache.set(key, entry);
    order.push(key);
    prune();
    startFetch(sid, mid, userId, entry);
  }

  // Walk the active session's turns and prefetch diffs for completed assistant turns.
  function sync() {
    let session;
    try {
      session = Sessions.Routed();
    } catch {
      return;
    }
    if (!session || !session.id) return;
    const sid = session.id;
    let turns;
    try {
      turns = Timeline.Turns(sid) || [];
    } catch {
      return;
    }
    let userId = null;
    const jobs = [];
    for (const turn of turns) {
      if (turn.role === "user") {
        userId = turn.messageId;
      } else if (turn.role === "assistant" && turn.completed && userId) {
        jobs.push([sid, turn.messageId, userId]);
      }
    }
    for (const job of jobs.slice(-MAX_SYNCED_TURNS)) ensure(job[0], job[1], job[2]);
  }

  // Re-sync when the transcript changes, the session changes, or the server comes back.
  try {
    Timeline.Changed.Connect(() => sync());
  } catch {}
  try {
    Sessions.RoutedChanged.Connect(() => sync());
  } catch {}
  try {
    Server.Connected.Connect(() => {
      for (const [key, entry] of cache) {
        if (entry.status === "error" || entry.status === "offline") {
          closeEntry(entry);
          cache.delete(key);
          const i = order.indexOf(key);
          if (i !== -1) order.splice(i, 1);
          openFiles.delete(key);
        }
      }
      sync();
      changed.Fire();
    });
  } catch {}

  function filesWord(n) {
    const m10 = n % 10;
    const m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return "файл";
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return "файла";
    return "файлов";
  }

  function diffHeight(patch) {
    const lines = patch ? patch.split("\n").length : 0;
    return Math.max(120, Math.min(440, lines * 17 + 24));
  }

  function renderEntry(view, props) {
    const key = entryKey(props.sessionId, props.messageId);
    const entry = cache.get(key);
    if (!entry || entry.status !== "ready" || entry.files.length === 0) return null;

    let added = 0;
    let removed = 0;
    for (const f of entry.files) {
      added += typeof f.additions === "number" ? f.additions : 0;
      removed += typeof f.deletions === "number" ? f.deletions : 0;
    }

    let open = openFiles.get(key);
    if (!open) {
      open = new Set();
      openFiles.set(key, open);
    }

    const rows = [];
    for (let i = 0; i < entry.files.length; i++) {
      const f = entry.files[i];
      const doc = entry.docs[i];
      if (!doc) continue;
      const fileKey = `${i}:${f.file}`;
      const isOpen = open.has(fileKey);
      const toggle = view.Handler((ev) => {
        const next = typeof ev.open === "boolean" ? ev.open : !isOpen;
        if (next) open.add(fileKey);
        else open.delete(fileKey);
        openFiles.set(key, open);
        changed.Fire();
      });
      const children = isOpen
        ? [
            ui.col({ w: "full", h: diffHeight(f.patch), mt: 2 }, [
              ui.diffView({ diff: doc, mode: "unified", expand: false, w: "full" }),
            ]),
          ]
        : [];
      rows.push(
        ui.collapsible(
          {
            key: `${key}:${fileKey}`,
            w: "full",
            title: f.file,
            badge: `+${typeof f.additions === "number" ? f.additions : 0} −${typeof f.deletions === "number" ? f.deletions : 0}`,
            size: "small",
            arrow: "after-title",
            open: isOpen,
            onToggle: toggle,
          },
          children,
        ),
      );
    }
    if (rows.length === 0) return null;

    return ui.col({ w: "full", gap: 3 }, [
      ui.text(`Изменения кода · ${entry.files.length} ${filesWord(entry.files.length)} · +${added} −${removed}`, {
        size: 12,
        color: "text-weak",
        mt: 4,
      }),
      ...rows,
    ]);
  }

  ctx.AddSlot({
    id: "changes-accordion",
    at: "session.message.footer",
    order: 50,
    render(view, props) {
      if (!props || !props.completed || !props.sessionId || !props.messageId) return null;
      const version = `${props.completed ? 1 : 0}:${changed.Version()}`;
      return view.Memo(`changes-${props.sessionId}-${props.messageId}`, version, () => renderEntry(view, props));
    },
  });

  sync();
});
