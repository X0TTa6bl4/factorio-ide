#!/usr/bin/env node
/** BASE-01.03: доступность рабочего приложения на хосте (не копия). */

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../../../../..");
const isoTree = path.join(here, "isolated-snapshot", "tree");
const hostPort = Number(process.env.F_LOGIC_PORT || 4178);
const containerPort = 4173;

function sha256File(abs) {
  return createHash("sha256").update(readFileSync(abs)).digest("hex");
}

const entryPaths = ["pages/configure/index.html", "pages/event/index.html", "pages/networks/index.html"];

const fileChecks = entryPaths.map((rel) => {
  const hostAbs = path.join(root, rel);
  const copyAbs = path.join(isoTree, rel);
  const hostOk = statSync(hostAbs).isFile();
  const hashHost = sha256File(hostAbs);
  const hashCopy = sha256File(copyAbs);
  return {
    path: rel,
    hostExists: hostOk,
    hostSha256: hashHost,
    copySha256: hashCopy,
    productInputsMatchCopy: hashHost === hashCopy,
  };
});

const uid = execFileSync("id", ["-u"], { encoding: "utf8" }).trim();
const gid = execFileSync("id", ["-g"], { encoding: "utf8" }).trim();
const image = "f-logic-dev:1.56.1";
const name = `f-logic-0100-avail-${process.pid}`;

let http = { attempted: false, host: `127.0.0.1:${hostPort}`, checks: [] };
try {
  execFileSync("docker", ["rm", "-f", name], { stdio: "ignore" });
  execFileSync(
    "docker",
    [
      "run",
      "-d",
      "--rm",
      "--name",
      name,
      "--init",
      "--user",
      `${uid}:${gid}`,
      "-e",
      "HOME=/tmp",
      "-e",
      "HOST=0.0.0.0",
      "-e",
      `PORT=${containerPort}`,
      "-e",
      "F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json",
      "-p",
      `127.0.0.1:${hostPort}:${containerPort}`,
      "-v",
      `${root}:/workspace`,
      "-w",
      "/workspace",
      image,
      "node",
      "dev/commands.mjs",
      "serve",
    ],
    { stdio: "ignore" },
  );
  execFileSync("sleep", ["2"]);
  http.attempted = true;
  for (const urlPath of ["/factorio-ide/pages/configure/", "/ui/"]) {
    const url = `http://127.0.0.1:${hostPort}${urlPath}`;
    const out = execFileSync("curl", ["-s", "-o", "/dev/null", "-w", "%{http_code}", url], {
      encoding: "utf8",
    }).trim();
    http.checks.push({ url, statusCode: Number(out), ok: out.startsWith("2") || out === "304" });
  }
} finally {
  try {
    execFileSync("docker", ["stop", name], { stdio: "ignore", timeout: 10_000 });
  } catch {
    /* already removed */
  }
}

const pass =
  fileChecks.every((f) => f.hostExists && f.productInputsMatchCopy) &&
  http.checks.length > 0 &&
  http.checks.every((c) => c.ok);

const report = {
  capturedAt: new Date().toISOString(),
  criterion: "BASE-01.03",
  scope: "host working tree (mount root = repo, не isolated-snapshot/tree)",
  command: `F_LOGIC_PORT=${hostPort} node media/verify-host-app-availability.mjs`,
  fileChecks,
  http,
  pass,
};

writeFileSync(path.join(here, "verify-host-app-availability.json"), `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify({ pass, http: http.checks }));
process.exit(pass ? 0 : 1);