"use strict";

// src/index.ts
var import_promises2 = require("node:fs/promises");
var import_node_path2 = require("node:path");

// ../cli/src/collect.ts
var import_node_fs = require("node:fs");
var import_promises = require("node:fs/promises");
var import_node_path = require("node:path");
var MAX_FILE = 1024 * 1024;
var MAX_TOTAL = 4 * MAX_FILE;
var MAX_FILES = 100;
var MAX_ENTRIES = 2e4;
var decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
var excluded = /^(?:\.|node_modules$|vendor$|Pods$|build$|dist$|coverage$|(?:secrets?|credentials?|keys?|(?:api|private|signing)[_-]?keys?|service[-_]account)(?:[._-]|$)|id_(?:rsa|ed25519))|\.(?:pem|key|p8|p12|pfx|jks|keystore|mobileprovision)$/i;
var unsafePath = /[\p{Cc}\p{Cf}:*?"<>|%]/u;
var evidence = /\.(?:swift|m|mm|kt|java|jsx?|tsx?|mjs|cjs)$/i;
var privateKey = /-----BEGIN [A-Z0-9 ]*PRIVATE KEY(?: BLOCK)?-----/;
var artifacts = /^(?:Info\.plist|PrivacyInfo\.xcprivacy|Podfile\.lock|Package\.resolved|AndroidManifest\.xml|build\.gradle(?:\..+)?|manifest\.json)$/;
var markers = ["Info.plist", "AndroidManifest.xml", "manifest.json"];
var targets = ["apple", "play", "chrome"];
function contained(parent, child) {
  const path = (0, import_node_path.relative)(parent, child);
  return !(0, import_node_path.isAbsolute)(path) && path !== ".." && !path.startsWith(".." + import_node_path.sep);
}
async function collect(path, target, workspace) {
  if ((await (0, import_promises.lstat)(path)).isSymbolicLink()) throw new Error("Choose an allowed project directory.");
  const root = await (0, import_promises.realpath)(path);
  if (!(await (0, import_promises.lstat)(root)).isDirectory() || workspace && !contained(await (0, import_promises.realpath)(workspace), root) || root.split(import_node_path.sep).some((part) => excluded.test(part))) {
    throw new Error("Choose an allowed project directory.");
  }
  const candidates = [];
  let entries = 0;
  let incomplete = false;
  async function walk(directory) {
    for await (const entry of await (0, import_promises.opendir)((0, import_node_path.join)(root, directory))) {
      if (++entries > MAX_ENTRIES) {
        incomplete = true;
        return;
      }
      const name = entry.name;
      if (excluded.test(name) || unsafePath.test(name) || name.length > 180 || /[. ]$|^ |^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name)) continue;
      const path2 = directory ? directory + "/" + name : name;
      if (path2.length > 512 || entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) await walk(path2);
      if (entry.isFile() && (artifacts.test(name) || evidence.test(name))) candidates.push(path2);
      if (entries > MAX_ENTRIES) return;
    }
  }
  await walk("");
  const priority = (path2) => markers.some((name) => name === (0, import_node_path.basename)(path2)) ? 0 : artifacts.test((0, import_node_path.basename)(path2)) ? 1 : 2;
  candidates.sort((a, b) => priority(a) - priority(b) || a.split("/").length - b.split("/").length || (a < b ? -1 : 1));
  const files = [];
  const seen = /* @__PURE__ */ new Set();
  let bytes = 0;
  for (const path2 of candidates) {
    const name = path2.normalize("NFC");
    const key = name.toLowerCase();
    const absolute = (0, import_node_path.join)(root, path2);
    if (seen.has(key)) {
      incomplete = true;
      continue;
    }
    if (files.length >= MAX_FILES || bytes === MAX_TOTAL) {
      incomplete = true;
      break;
    }
    if ((0, import_node_path.relative)(absolute, await (0, import_promises.realpath)(absolute)) !== "") {
      incomplete = true;
      continue;
    }
    const file = await (0, import_promises.open)(absolute, import_node_fs.constants.O_RDONLY | (import_node_fs.constants.O_NOFOLLOW ?? 0) | (import_node_fs.constants.O_NONBLOCK ?? 0));
    try {
      const stat = await file.stat();
      if (!stat.isFile() || stat.size > Math.min(MAX_FILE, MAX_TOTAL - bytes)) {
        incomplete = true;
        continue;
      }
      const buffer = Buffer.alloc(stat.size + 1);
      let length = 0;
      while (length < buffer.length) {
        const { bytesRead } = await file.read(buffer, length, buffer.length - length, length);
        if (!bytesRead) break;
        length += bytesRead;
      }
      if (length !== stat.size || buffer.subarray(0, length).includes(0)) {
        incomplete = true;
        continue;
      }
      let content;
      try {
        content = decoder.decode(buffer.subarray(0, length));
      } catch {
        incomplete = true;
        continue;
      }
      if (privateKey.test(content)) {
        incomplete = true;
        continue;
      }
      files.push({ path: name, content });
      seen.add(key);
      bytes += length;
    } finally {
      await file.close();
    }
  }
  const detected = targets.filter((_, index) => files.some((file) => (0, import_node_path.basename)(file.path) === markers[index]));
  return { files, bytes, incomplete, target: target === "auto" && detected.length === 1 ? detected[0] : target, detected };
}

// ../cli/src/client.ts
var defaultApi = "https://appsubmitgate.com";
var severities = ["critical", "high", "medium", "low"];
function isSeverity(value) {
  return severities.some((severity) => severity === value);
}
function webUrl(input2, api = false) {
  const url = new URL(input2);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (!(url.protocol === "https:" || url.protocol === "http:" && (!api || local)) || url.username || url.password || url.hash || api && url.search || input2.length > 2048) {
    throw new Error("Invalid URL. The API requires HTTPS outside localhost.");
  }
  return url;
}
function validateToken(token) {
  if (token && !/^asg_[A-Za-z0-9_-]{43}$/.test(token)) throw new Error("Invalid AppSubmitGate token format.");
}
var ScanApiError = class extends Error {
  constructor(exit, message) {
    super(message);
    this.exit = exit;
  }
  exit;
};
async function submit(options) {
  const api = new URL("/api/v1/scans", options.api);
  const headers = options.token ? { Authorization: "Bearer " + options.token } : void 0;
  const body = new FormData();
  body.set("target_ecosystem", options.target);
  body.set("artifact_source", options.source);
  if (options.policy) body.set("privacy_policy_url", options.policy.href);
  body.set("paths", JSON.stringify(options.files.map(({ path }) => path)));
  for (const file of options.files) body.append("files", new Blob([file.content]), "artifact");
  try {
    const response = await fetch(api, { method: "POST", headers, body, redirect: "error", signal: AbortSignal.timeout(45e3) });
    if (!response.ok) {
      const exit = [400, 413, 415, 422].includes(response.status) ? 2 : 3;
      throw new ScanApiError(exit, "Scan API returned HTTP " + response.status + ".");
    }
    const result = await response.json();
    if (result.status !== "completed") throw new ScanApiError(4, "The scan did not complete.");
    const report = new URL(result.report_url);
    if (!report.pathname.match(/^\/scan\/[\da-f-]{36}$/i) || report.username || report.password || report.search || !(report.protocol === "https:" || report.protocol === "http:" && report.origin === api.origin) || report.hash && !/^#claim=[A-Za-z0-9_-]{43}$/.test(report.hash) || result.highest_severity !== null && !isSeverity(result.highest_severity) || !Array.isArray(result.coverage?.needs_evidence) || !Array.isArray(result.free_teaser_findings)) {
      throw new Error("Invalid report");
    }
    const findings = result.free_teaser_findings.map((item) => {
      if (!isSeverity(item.severity) || typeof item.title !== "string" || typeof item.remediation !== "string") {
        throw new Error("Invalid finding");
      }
      return { severity: item.severity, title: item.title, remediation: item.remediation };
    });
    return {
      report_url: report.href,
      highest_severity: result.highest_severity,
      findings,
      incomplete: result.coverage.needs_evidence.length > 0 || result.coverage.policy === "unavailable"
    };
  } catch (error) {
    if (error instanceof ScanApiError) throw error;
    throw new ScanApiError(3, "The scan API could not be reached or returned an invalid response.");
  }
}

// ../cli/src/output.ts
function scanExit(result, failOn, truncated = false) {
  if (result.highest_severity && severities.indexOf(result.highest_severity) <= severities.indexOf(failOn)) return 1;
  return result.incomplete || truncated ? 4 : 0;
}

// src/output.ts
function annotation(kind, message) {
  return "::" + kind + " title=AppSubmitGate::" + message.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A");
}
function outcome(code) {
  switch (code) {
    case 0:
      return "Scan passed.";
    case 1:
      return "Scan reached the configured severity threshold.";
    case 2:
      return "Scan configuration or input is invalid.";
    case 3:
      return "Scan authentication or API request failed.";
    default:
      return "Scan needs additional evidence.";
  }
}
function summary(code) {
  return "### AppSubmitGate\n\n" + outcome(code) + "\n";
}

// src/index.ts
var input = (name) => (process.env["INPUT_" + name.toUpperCase()] ?? "").trim();
async function postComment(code) {
  const { GITHUB_EVENT_NAME, GITHUB_EVENT_PATH, GITHUB_REPOSITORY, GITHUB_TOKEN } = process.env;
  if (GITHUB_EVENT_NAME !== "pull_request" || !GITHUB_EVENT_PATH || !GITHUB_REPOSITORY || !GITHUB_TOKEN) {
    console.log(annotation("warning", "PR comments require a pull_request event and a GitHub token with write permissions."));
    return;
  }
  try {
    const event = JSON.parse(await (0, import_promises2.readFile)(GITHUB_EVENT_PATH, "utf8"));
    if (!event.pull_request || !Number.isSafeInteger(event.number) || event.number < 1 || !/^[\w.-]+\/[\w.-]+$/.test(GITHUB_REPOSITORY)) throw new Error("Invalid pull request");
    const api = webUrl(process.env.GITHUB_API_URL ?? "https://api.github.com", true);
    if (api.protocol !== "https:") throw new Error("Invalid GitHub API");
    const url = new URL("/repos/" + GITHUB_REPOSITORY + "/issues/" + event.number + "/comments", api);
    const response = await fetch(url, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(1e4),
      headers: { Authorization: "Bearer " + GITHUB_TOKEN, Accept: "application/vnd.github+json", "Content-Type": "application/json" },
      body: JSON.stringify({ body: summary(code) })
    });
    if (!response.ok) throw new Error("Comment rejected");
  } catch {
    console.log(annotation("warning", "The PR summary comment could not be posted."));
  }
}
async function scan() {
  const target = input("target") || "auto";
  const failOn = input("fail-on") || "high";
  const comment = input("comment") || "false";
  const path = input("path") || ".";
  const workspace = process.env.GITHUB_WORKSPACE;
  if (!workspace || (0, import_node_path2.isAbsolute)(path) || target !== "auto" && !targets.some((item) => item === target) || !isSeverity(failOn) || !["true", "false"].includes(comment) || process.env.GITHUB_EVENT_NAME === "pull_request_target") return 2;
  try {
    const api = webUrl(input("api-url") || defaultApi, true);
    const policy = input("policy-url") ? webUrl(input("policy-url")) : void 0;
    const token = input("token") || void 0;
    validateToken(token);
    const evidence2 = await collect((0, import_node_path2.resolve)(workspace, path), target, workspace);
    if (evidence2.target === "auto" && evidence2.detected.length > 1) return 2;
    if (!evidence2.files.length || !evidence2.target || evidence2.target === "auto") return 4;
    const result = await submit({ api, policy, token, target: evidence2.target, files: evidence2.files, source: "github_action" });
    return scanExit(result, failOn, evidence2.incomplete);
  } catch (error) {
    return error instanceof ScanApiError ? error.exit : 2;
  }
}
async function main() {
  const code = await scan();
  process.exitCode = code;
  if (code) console.log(annotation(code === 4 ? "warning" : "error", outcome(code)));
  else console.log(outcome(code));
  if (process.env.GITHUB_STEP_SUMMARY) {
    try {
      await (0, import_promises2.appendFile)(process.env.GITHUB_STEP_SUMMARY, summary(code));
    } catch {
      console.log(annotation("warning", "The job summary could not be written."));
    }
  }
  if (input("comment") === "true" && code !== 2) await postComment(code);
}
void main();
