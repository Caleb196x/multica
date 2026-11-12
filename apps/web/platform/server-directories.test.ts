// @vitest-environment node

import { mkdtemp, mkdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { browseServerDirectories } from "./server-directories";

let scratch: string;
let root: string;
const machine = { daemon_id: "daemon-1", runtime_mode: "local", status: "online", owner_id: "user-1", visibility: "private", shared_with: [] };
const authorizeWith = (runtimes: unknown) => (input: string | URL | Request, _options?: RequestInit) => Promise.resolve(Response.json(String(input).endsWith("/api/me") ? { id: "user-1" } : runtimes));
const allowed = authorizeWith([machine]);
const headers = { Authorization: "Bearer test-session", "X-Workspace-ID": "workspace-1" };
function request(directory = "", daemon = "daemon-1") {
  const search = new URLSearchParams({ daemon_id: daemon });
  if (directory) search.set("path", directory);
  return new Request("http://app.test/api/server-directories?" + search, { headers });
}
function env() { return { REMOTE_API_URL: "http://backend:8080", MULTICA_DIRECTORY_ROOT: root, MULTICA_DIRECTORY_DAEMON_ID: "daemon-1" }; }

beforeEach(async () => {
  scratch = await mkdtemp(path.join(tmpdir(), "multica-directory-test-"));
  root = path.join(scratch, "projects");
  await mkdir(path.join(root, "app", "src"), { recursive: true });
  await mkdir(path.join(root, "empty"));
  await mkdir(path.join(root, ".hidden"));
  await mkdir(path.join(scratch, "outside"));
  await writeFile(path.join(root, "secret.txt"), "must never be listed");
  await symlink(path.join(root, "app"), path.join(root, "app-link"));
  await symlink(path.join(scratch, "outside"), path.join(root, "escape"));
});
afterEach(async () => { await rm(scratch, { recursive: true, force: true }); });

describe("server directory browser", () => {
  it("requires authentication before accessing the machine", async () => {
    const fetchImpl = vi.fn(allowed);
    const response = await browseServerDirectories(new Request("http://app.test/api/server-directories"), env(), fetchImpl);
    expect(response.status).toBe(401);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it.each([401, 403])("preserves denied runtime access (%s)", async (status) => {
    const response = await browseServerDirectories(request(), env(), async () => new Response(null, { status }));
    expect(response.status).toBe(status);
  });

  it.each([{ runtimes: [] }, { runtimes: [{ ...machine, status: "offline" }] }, { runtimes: [{ ...machine, daemon_id: "someone-else" }] }])("requires a visible online runtime", async ({ runtimes }) => {
    const response = await browseServerDirectories(request(), env(), authorizeWith(runtimes));
    expect(response.status).toBe(403);
  });

  it("lists folders only, forwards workspace credentials, and allows selecting the configured project root", async () => {
    const fetchImpl = vi.fn(allowed);
    const response = await browseServerDirectories(request(), env(), fetchImpl);
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({
      path: root, parent: null, selectable: true,
      entries: ["app", "app-link", "empty"].map((name) => ({ name, path: path.join(root, name) })),
    });
    const [url, options] = fetchImpl.mock.calls.find(([url]) => String(url).endsWith("/api/runtimes")) as [string, RequestInit];
    expect(url).toBe("http://backend:8080/api/runtimes");
    expect(new Headers(options.headers).get("X-Workspace-ID")).toBe("workspace-1");
    expect(new Headers(options.headers).get("Authorization")).toBe("Bearer test-session");
  });

  it("opens an empty project folder and returns its parent", async () => {
    const response = await browseServerDirectories(request(path.join(root, "empty")), env(), allowed);
    expect(await response.json()).toEqual({ path: path.join(root, "empty"), parent: root, entries: [], selectable: true });
  });

  it("does not confuse an administrator's inventory visibility with machine-owner consent", async () => {
    const response = await browseServerDirectories(request(), env(), authorizeWith([{ ...machine, owner_id: "other-owner" }]));
    expect(response.status).toBe(403);
  });

  it.each([
    { visibility: "private", shared_with: ["user-1"] },
    { visibility: "public", shared_with: [] },
  ])("accepts explicit machine-owner sharing", async (access) => {
    const response = await browseServerDirectories(request(), env(), authorizeWith([{ ...machine, owner_id: "other-owner", ...access }]));
    expect(response.status).toBe(200);
  });

  it("refuses an ownerless runtime even if it is public", async () => {
    const response = await browseServerDirectories(request(), env(), authorizeWith([{ ...machine, owner_id: null, visibility: "public" }]));
    expect(response.status).toBe(403);
  });

  it.each(["../outside", ".hidden", "escape"])("rejects traversal, hidden paths and escaping symlinks: %s", async (relative) => {
    const response = await browseServerDirectories(request(path.join(root, relative)), env(), allowed);
    expect(response.status).toBe(403);
  });

  it("does not mistake a similarly prefixed sibling for a descendant", async () => {
    await mkdir(root + "-private");
    const response = await browseServerDirectories(request(root + "-private"), env(), allowed);
    expect(response.status).toBe(403);
  });

  it("rejects requests for an unconfigured machine", async () => {
    const fetchImpl = vi.fn(allowed);
    expect((await browseServerDirectories(request("", "other-daemon"), env(), fetchImpl)).status).toBe(404);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("fails closed when the runtime service is unreachable", async () => {
    const response = await browseServerDirectories(request(), env(), async () => { throw new Error("unreachable"); });
    expect(response.status).toBe(502);
  });
});
