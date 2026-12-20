// Code Changes Accordion — an OpenCode Desktop GUI plugin.
// Adds collapsible per-file diff accordions under each completed assistant turn.
// Diffs are rendered as plain monospaced text lines (no native ui.diffView), which
// avoids the rune-kit-core diff-viewer panic (index_out_of_bounds) seen with custom diffs.

const plugin = require("@opencode/plugin");
const ui = require("@opencode/ui");

const MAX_CACHED = 24;
const MAX_SYNCED_TURNS = 40;
const MAX_DIFF_LINES = 400;

module.exports = plugin.defineWindow((ctx) => {
  const Server = ctx.GetService("Server");
  const Timeline = ctx.GetService("Timeline");
  const Sessions = ctx.GetService("Sessions");

  const changed = ctx.CreateSignal();

  // key = `${sessionId}:${assistantMessageId}`
  const cache = new Map();
  const order = [];
  const openFiles = new Map(); // key -> Set<fileKey>

  function entryKey(sid, mid) {
    return `${sid}:${mid}`;
  }

  function prune() {
    while (order.length > MAX_CACHED) {
      const key = order.shift();
      cache.delete(key);
      openFiles.delete(key);
    }
  }

  function fileList(body) {
    if (Array.isArray(body)) return body;
    if (body && Array.isArray(body.data)) return body.data;
    return [];
  }

  function parsePatch(patch) {
    const lines = [];
    let total = 0;
    for (const raw of String(patch || "").split("\n")) {
      if (
        !raw ||
        raw.startsWith("diff --git ") ||
        raw.startsWith("index ") ||
        raw.startsWith("new file") ||
        raw.startsWith("deleted file") ||
        raw.startsWith("similarity ") ||
        raw.startsWith("rename ") ||
        raw.startsWith("Index: ") ||
        raw.startsWith("===") ||
        raw.startsWith("--- ") ||
        raw.startsWith("+++ ") ||
        raw.startsWith("\\ No newline")
      ) {
        continue;
      }
      total++;
      if (lines.length >= MAX_DIFF_LINES) continue;
      const ch = raw[0];
      const kind = ch === "+" ? "add" : ch === "-" ? "del" : raw.startsWith("@@") ? "hunk" : "ctx";
      lines.push({ text: raw, kind });
    }
    return { lines, truncated: total > MAX_DIFF_LINES };
  }

  function countPatch(patch) {
    let additions = 0;
    let deletions = 0;
    for (const line of String(patch || "").split("\n")) {
      if (line.startsWith("+") && !line.startsWith("+++")) additions++;
      else if (line.startsWith("-") && !line.startsWith("---")) deletions++;
    }
    return { additions, deletions };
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

  function normalizeFile(f) {
    const parsed = parsePatch(f.patch);
    const counts = countPatch(f.patch);
    return {
      file: f.file,
      additions: typeof f.additions === "number" ? f.additions : counts.additions,
      deletions: typeof f.deletions === "number" ? f.deletions : counts.deletions,
      lines: parsed.lines,
      truncated: parsed.truncated,
    };
  }

  function startFetch(sid, mid, userId, entry) {
    if (!Server.IsLive()) {
      entry.status = "offline";
      return;
    }
    task.spawn(async () => {
      try {
        let files = [];
        const path = `/api/session/${Server.EncodeUri(sid)}/diff?from=${Server.EncodeUri(userId)}`;
        const res = await Server.RequestAsync("GET", path);
        if (res && res.ok) {
          files = fileList(res.json).filter(
            (f) => f && typeof f.file === "string" && typeof f.patch === "string" && f.patch.trim() !== "",
          );
        }
        if (files.length === 0) {
          files = await toolFiles(sid, mid);
        }
        if (files.length === 0) {
          entry.status = "empty";
          changed.Fire();
          return;
        }
        entry.files = files.map(normalizeFile);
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
    const entry = { status: "loading", files: [], error: null };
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

  try {
    Timeline.Changed.Connect(() => sync());
  } catch {}
  try {
    Sessions.RoutedChanged.Connect(() => sync());
  } catch {}
  try {
    Server.Connected.Connect(() => {
      for (const key of Array.from(cache.keys())) {
        const entry = cache.get(key);
        if (entry.status === "error" || entry.status === "offline") {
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

  function lineColor(kind) {
    if (kind === "add") return "status-success";
    if (kind === "del") return "status-danger";
    if (kind === "hunk") return "text-weak";
    return undefined;
  }

  function renderEntry(view, props) {
    const key = entryKey(props.sessionId, props.messageId);
    const entry = cache.get(key);
    if (!entry || entry.status !== "ready" || entry.files.length === 0) return null;

    let added = 0;
    let removed = 0;
    for (const f of entry.files) {
      added += f.additions || 0;
      removed += f.deletions || 0;
    }

    let open = openFiles.get(key);
    if (!open) {
      open = new Set();
      openFiles.set(key, open);
    }

    const rows = [];
    for (let i = 0; i < entry.files.length; i++) {
      const f = entry.files[i];
      const fileKey = `${i}:${f.file}`;
      const isOpen = open.has(fileKey);
      const toggle = view.Handler((ev) => {
        const next = typeof ev.open === "boolean" ? ev.open : !isOpen;
        if (next) open.add(fileKey);
        else open.delete(fileKey);
        openFiles.set(key, open);
        changed.Fire();
      });
      let children = [];
      if (isOpen) {
        const lineNodes = f.lines.map((line, index) => {
          const color = lineColor(line.kind);
          const textProps = {
            key: `${fileKey}:line:${index}`,
            size: 12,
            lineHeight: 16,
            mono: true,
            wrap: true,
            selectable: true,
          };
          if (color) textProps.color = color;
          return ui.text(line.text, textProps);
        });
        if (f.truncated) {
          lineNodes.push(
            ui.text(`… показаны первые ${MAX_DIFF_LINES} строк изменения`, {
              key: `${fileKey}:truncated`,
              size: 11,
              color: "text-weak",
              mt: 4,
            }),
          );
        }
        children = [ui.col({ w: "full", gap: 0, mt: 2, pl: 8, pr: 8 }, lineNodes)];
      }
      rows.push(
        ui.collapsible(
          {
            key: `${key}:${fileKey}`,
            w: "full",
            title: f.file,
            badge: `+${f.additions || 0} −${f.deletions || 0}`,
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
