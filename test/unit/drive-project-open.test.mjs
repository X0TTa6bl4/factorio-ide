import assert from "node:assert/strict";
import test from "node:test";
import { CONFIGURATION_EXAMPLE } from "../../src/config-editor.js";
import { packWorkbench } from "../../src/draft-store.js";
import { encodeWorkbenchProject } from "../../src/project-identity.js";
import {
  fetchDriveProjectPayload,
  formatDriveListTime,
  listDriveProjectEntries,
  projectListDisplayLabel,
} from "../../src/drive-project-open.js";
import { isDriveListableProjectCandidate } from "../../src/drive-files-api.js";

function scenario() {
  return {
    source: "",
    everyTick: true,
    inputChanged: false,
    stateText: "{}",
    timeoutMs: "1000",
  };
}

function snapshot(name = "Main") {
  return packWorkbench({
    scheme: CONFIGURATION_EXAMPLE,
    scenario: scenario(),
    active: "s1",
    tree: [{
      id: "s1",
      type: "section",
      name,
      scheme: CONFIGURATION_EXAMPLE,
      scenario: scenario(),
    }],
  });
}

test("кандидаты списка: json-файлы без папок", () => {
  assert.equal(isDriveListableProjectCandidate({ mimeType: "application/vnd.google-apps.folder", name: "x" }), false);
  assert.equal(isDriveListableProjectCandidate({ mimeType: "application/json", name: "a.json" }), true);
  assert.equal(isDriveListableProjectCandidate({ mimeType: "text/plain", name: "draft.txt" }), true);
  assert.equal(isDriveListableProjectCandidate({ mimeType: "image/png", name: "a.png" }), false);
});

test("одноимённые файлы различаются по метке", () => {
  const entries = [
    { id: "aaaaaa111111", name: "Loop.json", modifiedTime: "2026-06-01T12:00:00.000Z" },
    { id: "bbbbbb222222", name: "Loop.json", modifiedTime: "2026-07-01T12:00:00.000Z" },
  ];
  const a = projectListDisplayLabel(entries, entries[0]);
  const b = projectListDisplayLabel(entries, entries[1]);
  assert.notEqual(a, b);
  assert.match(a, /Loop\.json/);
  assert.match(b, /Loop\.json/);
  assert.ok(formatDriveListTime("2026-06-01T12:00:00.000Z"));
});

test("список читает все страницы и отбрасывает не-json", async () => {
  const calls = [];
  const http = async (url) => {
    calls.push(url);
    if (url.includes("pageToken=page-2")) {
      return new Response(JSON.stringify({
        files: [{ id: "3", name: "c.json", mimeType: "application/json", modifiedTime: "2026-01-03T00:00:00.000Z" }],
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    return new Response(JSON.stringify({
      files: [
        { id: "1", name: "a.json", mimeType: "application/json", modifiedTime: "2026-01-01T00:00:00.000Z" },
        { id: "2", name: "skip.png", mimeType: "image/png", modifiedTime: "2026-01-02T00:00:00.000Z" },
      ],
      nextPageToken: "page-2",
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  };
  const result = await listDriveProjectEntries({
    fetch: http,
    accessToken: "t",
    folderId: "fld",
  });
  assert.equal(result.ok, true);
  assert.equal(result.entries.length, 2);
  assert.equal(calls.length, 2);
});

test("загрузка возвращает decoded и признак записи", async () => {
  const identity = {
    version: 1,
    projectId: "00000000-0000-4000-8000-000000000099",
    name: "Remote",
    syncEnabled: true,
    driveFileId: "",
  };
  const content = encodeWorkbenchProject(identity, snapshot("Remote"));
  const http = async (url) => {
    if (url.includes("?alt=media")) {
      return new Response(content, { status: 200 });
    }
    return new Response(JSON.stringify({
      id: "file-9",
      name: "Remote.json",
      md5Checksum: "abc",
      modifiedTime: "2026-08-01T09:00:00.000Z",
      trashed: false,
      capabilities: { canEdit: false },
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  };
  const loaded = await fetchDriveProjectPayload({
    fetch: http,
    accessToken: "t",
    fileId: "file-9",
  });
  assert.equal(loaded.ok, true);
  assert.equal(loaded.writable, false);
  assert.equal(loaded.decoded.identity.name, "Remote");
});

test("повреждённый файл помечается invalid", async () => {
  const http = async (url) => {
    if (url.includes("?alt=media")) return new Response("{not-json", { status: 200 });
    return new Response(JSON.stringify({
      id: "x",
      name: "bad.json",
      trashed: false,
      capabilities: { canEdit: true },
    }), { status: 200, headers: { "Content-Type": "application/json" } });
  };
  const loaded = await fetchDriveProjectPayload({ fetch: http, accessToken: "t", fileId: "x" });
  assert.equal(loaded.ok, false);
  assert.equal(loaded.kind, "invalid");
});