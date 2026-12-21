import { appendFile, readFile } from "node:fs/promises";
import { isAbsolute, resolve } from "node:path";
import { collect, targets, type Target } from "../../cli/src/collect.js";
import { defaultApi, isSeverity, ScanApiError, submit, validateToken, webUrl } from "../../cli/src/client.js";
import { scanExit } from "../../cli/src/output.js";
import { annotation, outcome, summary } from "./output.js";

const input = (name: string) => (process.env["INPUT_" + name.toUpperCase()] ?? "").trim();

async function postComment(code: number) {
  const { GITHUB_EVENT_NAME, GITHUB_EVENT_PATH, GITHUB_REPOSITORY, GITHUB_TOKEN } = process.env;
  if (GITHUB_EVENT_NAME !== "pull_request" || !GITHUB_EVENT_PATH || !GITHUB_REPOSITORY || !GITHUB_TOKEN) {
    console.log(annotation("warning", "PR comments require a pull_request event and a GitHub token with write permissions."));
    return;
  }
  try {
    const event = JSON.parse(await readFile(GITHUB_EVENT_PATH, "utf8"));
    if (!event.pull_request || !Number.isSafeInteger(event.number) || event.number < 1 ||
        !/^[\w.-]+\/[\w.-]+$/.test(GITHUB_REPOSITORY)) throw new Error("Invalid pull request");
    const api = webUrl(process.env.GITHUB_API_URL ?? "https://api.github.com", true);
    if (api.protocol !== "https:") throw new Error("Invalid GitHub API");
    const url = new URL("/repos/" + GITHUB_REPOSITORY + "/issues/" + event.number + "/comments", api);
    const response = await fetch(url, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(10_000),
      headers: { Authorization: "Bearer " + GITHUB_TOKEN, Accept: "application/vnd.github+json", "Content-Type": "application/json" },
      body: JSON.stringify({ body: summary(code) }),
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
  if (!workspace || isAbsolute(path) || (target !== "auto" && !targets.some((item) => item === target)) ||
      !isSeverity(failOn) || !["true", "false"].includes(comment) || process.env.GITHUB_EVENT_NAME === "pull_request_target") return 2;
  try {
    const api = webUrl(input("api-url") || defaultApi, true);
    const policy = input("policy-url") ? webUrl(input("policy-url")) : undefined;
    const token = input("token") || undefined;
    validateToken(token);
    const evidence = await collect(resolve(workspace, path), target as Target | "auto", workspace);
    if (evidence.target === "auto" && evidence.detected.length > 1) return 2;
    if (!evidence.files.length || !evidence.target || evidence.target === "auto") return 4;
    const result = await submit({ api, policy, token, target: evidence.target, files: evidence.files, source: "github_action" });
    return scanExit(result, failOn, evidence.incomplete);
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
    try { await appendFile(process.env.GITHUB_STEP_SUMMARY, summary(code)); }
    catch { console.log(annotation("warning", "The job summary could not be written.")); }
  }
  if (input("comment") === "true" && code !== 2) await postComment(code);
}

void main();
