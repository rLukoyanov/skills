// Pure helpers for the Code Changes Accordion plugin.
// Kept dependency-free so they can be unit-tested with `node --test`.

function filesWord(n) {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return "файл";
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return "файла";
  return "файлов";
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

function parsePatch(patch, maxLines) {
  const limit = Number.isFinite(maxLines) && maxLines > 0 ? Math.min(5000, Math.floor(maxLines)) : 400;
  const lines = [];
  let total = 0;
  let oldLine = 0;
  let newLine = 0;
  let started = false;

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

    if (raw.startsWith("@@")) {
      started = true;
      const match = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(raw);
      if (match) {
        oldLine = Number(match[1]);
        newLine = Number(match[2]);
      }
      total++;
      if (lines.length < limit) {
        lines.push({ text: raw, kind: "hunk", oldNo: null, newNo: null });
      }
      continue;
    }

    total++;
    if (lines.length >= limit) continue;

    const ch = raw[0];
    if (ch === "+") {
      lines.push({ text: raw, kind: "add", oldNo: null, newNo: started ? newLine : null });
      newLine++;
    } else if (ch === "-") {
      lines.push({ text: raw, kind: "del", oldNo: started ? oldLine : null, newNo: null });
      oldLine++;
    } else {
      lines.push({
        text: raw,
        kind: "ctx",
        oldNo: started ? oldLine : null,
        newNo: started ? newLine : null,
      });
      oldLine++;
      newLine++;
    }
  }

  return { lines, truncated: total > limit };
}

function mergeFiles(files) {
  const merged = new Map();
  for (const f of files || []) {
    if (!f || typeof f.file !== "string" || typeof f.patch !== "string" || f.patch.trim() === "") continue;
    const prev = merged.get(f.file);
    if (prev) {
      const prevCounts = countPatch(prev.patch);
      const counts = countPatch(f.patch);
      merged.set(f.file, {
        ...f,
        patch: `${prev.patch}\n${f.patch}`,
        additions:
          (typeof prev.additions === "number" ? prev.additions : prevCounts.additions) +
          (typeof f.additions === "number" ? f.additions : counts.additions),
        deletions:
          (typeof prev.deletions === "number" ? prev.deletions : prevCounts.deletions) +
          (typeof f.deletions === "number" ? f.deletions : counts.deletions),
      });
    } else {
      merged.set(f.file, f);
    }
  }
  return Array.from(merged.values());
}

module.exports = { filesWord, countPatch, parsePatch, mergeFiles };
