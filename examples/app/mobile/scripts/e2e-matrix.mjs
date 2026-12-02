/**
 * The platform matrix of `npm run e2e:mobile -- --both` (scripts/e2e.mjs): one row per flow, a
 * column per platform, read from each platform's Maestro output — its JUnit report.xml for the
 * verdict and the failure's message, and the flow's commands.json for the step that failed and
 * the screenshot Maestro took of it.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, join, relative } from "node:path";

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function unescapeXml(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => {
    if (e[0] === "#") {
      return String.fromCodePoint(
        e[1] === "x" ? Number.parseInt(e.slice(2), 16) : Number(e.slice(1)),
      );
    }
    return ENTITIES[e] ?? m;
  });
}

/**
 * The flows of a Maestro JUnit report, in the order they ran: `{ name, ok, failure }`, `failure`
 * the message of the step that failed (Maestro's `<failure>`), null for a flow that passed.
 */
export function parseJunit(xml) {
  const flows = [];
  for (const m of xml.matchAll(/<testcase\b([^>]*?)(\/>|>([\s\S]*?)<\/testcase>)/g)) {
    const attrs = Object.fromEntries(
      [...m[1].matchAll(/(\w+)="([^"]*)"/g)].map(([, k, v]) => [k, unescapeXml(v)]),
    );
    const body = m[3] ?? "";
    const fail = body.match(/<(failure|error)\b[^>]*?(?:\/>|>([\s\S]*?)<\/\1>)/);
    const ok = !fail && (attrs.status ?? "SUCCESS") === "SUCCESS";
    flows.push({
      name: attrs.name ?? attrs.id,
      ok,
      // The message, not a stack trace under it (Maestro puts one in for a driver error).
      failure: ok
        ? null
        : unescapeXml(fail?.[2] ?? "")
            .trim()
            .split("\n")[0]
            ?.trim() ||
          attrs.status ||
          "failed",
    });
  }
  return flows;
}

/**
 * The step of a failed flow, from Maestro's commands.json: the deepest failed command whose error
 * is the report's message (the runFlow around it fails with it too), its 1-based number in the
 * flow and its screenshot (relative to the flow's output folder).
 */
export function failedStep(commands, message) {
  let best = null;
  for (const c of commands) {
    const md = c.metadata ?? {};
    if (md.status !== "FAILED") continue;
    if (message && md.error?.message && md.error.message !== message) continue;
    if (!best || (md.depth ?? 0) > (best.metadata.depth ?? 0)) best = c;
  }
  if (!best) return null;
  const md = best.metadata;
  const name = Object.keys(best.command ?? {})[0]?.replace(/Command$/, "") ?? "step";
  const shot = (md.artifacts ?? []).find((a) => a.type === "SCREENSHOT")?.path ?? null;
  return { step: (md.sequenceNumber ?? 0) + 1, command: name, screenshot: shot };
}

/** The flow's folder in Maestro's `--test-output-dir` (`<dir>/<run>/<flow>/`), when there is one. */
function flowDir(maestroDir, flow) {
  if (!existsSync(maestroDir)) return null;
  for (const run of readdirSync(maestroDir).sort().reverse()) {
    const d = join(maestroDir, run, flow);
    if (existsSync(join(d, "commands.json"))) return d;
  }
  return null;
}

/**
 * One platform's results: `{ ran, note, flows: Map<name, { ok, text, screenshot }> }`, read from
 * `<out>/report.xml` and `<out>/maestro/`. `ran` is false when the run made no report (it failed
 * before Maestro); `note` then says why, from `error` when the caller has it. With a report the
 * rows say what failed, and there is no note.
 * @param {string} out
 * @param {string | null} [error]
 */
export function readPlatform(out, error = null) {
  const report = join(out, "report.xml");
  const flows = new Map();
  if (!existsSync(report)) {
    return { ran: false, note: error ?? "no report.xml", flows };
  }
  for (const f of parseJunit(readFileSync(report, "utf8"))) {
    if (f.ok) {
      flows.set(f.name, { ok: true, text: "✅", screenshot: null });
      continue;
    }
    const dir = flowDir(join(out, "maestro"), f.name);
    let step = null;
    if (dir) {
      try {
        step = failedStep(JSON.parse(readFileSync(join(dir, "commands.json"), "utf8")), f.failure);
      } catch {
        // No readable commands.json: the report's message alone.
      }
    }
    const where = step ? `step ${step.step} \`${step.command}\`: ` : "";
    flows.set(f.name, {
      ok: false,
      text: `❌ ${where}${f.failure}`,
      screenshot: step?.screenshot && dir ? join(dir, step.screenshot) : null,
    });
  }
  return { ran: true, note: null, flows };
}

function cell(s) {
  return s.replaceAll("|", "\\|").replaceAll("\n", " ");
}

/**
 * The matrix as markdown. `platforms`: `[{ name, result }]` (result from readPlatform), `expected`:
 * the flows the run was asked for (a flow no platform reported still gets its row), `base`: the
 * folder the screenshot links are relative to.
 */
export function matrixMarkdown(platforms, expected, base, meta = {}) {
  // The order the flows ran in (config.yaml's flowsOrder), then any flow no platform reported.
  const names = [];
  for (const { result } of platforms) {
    for (const n of result.flows.keys()) if (!names.includes(n)) names.push(n);
  }
  for (const n of expected) if (!names.includes(n)) names.push(n);
  const lines = ["# Mobile e2e matrix", ""];
  if (meta.when) lines.push(`Run ${meta.when}${meta.commit ? ` on ${meta.commit}` : ""}.`, "");
  const totals = platforms.map(({ name, result }) => {
    if (!result.ran) return `- **${name}**: not run — ${result.note}`;
    const vals = [...result.flows.values()];
    const passed = vals.filter((v) => v.ok).length;
    return `- **${name}**: ${passed}/${vals.length} passed${result.note ? ` (${result.note})` : ""}`;
  });
  lines.push(...totals, "");
  lines.push(`| flow | ${platforms.map((p) => p.name).join(" | ")} |`);
  lines.push(`| --- | ${platforms.map(() => "---").join(" | ")} |`);
  for (const n of names) {
    const cells = platforms.map(({ result }) => {
      if (!result.ran) return "— not run";
      const r = result.flows.get(n);
      if (!r) return "— not reported";
      const link = r.screenshot ? ` ([screenshot](${relative(base, r.screenshot)}))` : "";
      return cell(r.text) + link;
    });
    lines.push(`| ${n} | ${cells.join(" | ")} |`);
  }
  return `${lines.join("\n")}\n`;
}

/** The flows a run of `targets` (flow files or folders) asks for, by name, in name order. */
export function expectedFlows(targets) {
  const names = [];
  for (const t of targets) {
    if (t.endsWith(".yaml") || t.endsWith(".yml")) {
      names.push(basename(t).replace(/\.ya?ml$/, ""));
    } else if (existsSync(t)) {
      for (const f of readdirSync(t).sort()) {
        if (/\.ya?ml$/.test(f) && f !== "config.yaml") names.push(f.replace(/\.ya?ml$/, ""));
      }
    }
  }
  return names;
}
