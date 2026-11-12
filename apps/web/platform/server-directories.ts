import { readdir, realpath, stat } from "node:fs/promises";
import path from "node:path";
import { resolveRemoteApiUrl } from "../config/runtime-urls";

type RuntimeEnv = Record<string, string | undefined>;
type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

function json(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

function inside(root: string, target: string): boolean {
  const relative = path.relative(root, target);
  return relative === "" || (!relative.startsWith(".." + path.sep) && relative !== ".." && !path.isAbsolute(relative));
}

function visible(root: string, target: string): boolean {
  return inside(root, target) && !path.relative(root, target).split(path.sep).some((part) => part.startsWith("."));
}

function canBrowseMachine(runtime: unknown, daemonId: string, userId: string): boolean {
  if (runtime === null || typeof runtime !== "object" ||
    !("daemon_id" in runtime) || runtime.daemon_id !== daemonId ||
    !("runtime_mode" in runtime) || runtime.runtime_mode !== "local" ||
    !("status" in runtime) || runtime.status !== "online" ||
    !("owner_id" in runtime) || typeof runtime.owner_id !== "string" || !runtime.owner_id) return false;
  return runtime.owner_id === userId ||
    ("visibility" in runtime && runtime.visibility === "public") ||
    ("shared_with" in runtime && Array.isArray(runtime.shared_with) && runtime.shared_with.includes(userId));
}

/** List folders in the explicitly mounted, read-only directory on this web host. */
export async function browseServerDirectories(
  request: Request,
  env: RuntimeEnv = process.env,
  fetchImpl: FetchLike = fetch,
): Promise<Response> {
  const headers = new Headers();
  for (const key of ["authorization", "cookie", "x-workspace-id", "x-workspace-slug"]) {
    const value = request.headers.get(key);
    if (value) headers.set(key, value);
  }
  if (!headers.has("authorization") && !headers.has("cookie")) return json({ error: "authentication required" }, 401);
  if (!headers.has("x-workspace-id") && !headers.has("x-workspace-slug")) return json({ error: "workspace required" }, 400);
  const root = env.MULTICA_DIRECTORY_ROOT;
  const daemonId = env.MULTICA_DIRECTORY_DAEMON_ID;
  const origin = resolveRemoteApiUrl(env);
  if (!root || !daemonId || !origin) return json({ error: "directory browser is not configured" }, 503);
  const params = new URL(request.url).searchParams;
  if (params.get("daemon_id") !== daemonId) return json({ error: "directory browser is unavailable for this machine" }, 404);

  try {
    const options: RequestInit = { headers, cache: "no-store", signal: AbortSignal.any([request.signal, AbortSignal.timeout(5000)]) };
    const [identityResponse, response] = await Promise.all([
      fetchImpl(origin + "/api/me", options),
      fetchImpl(origin + "/api/runtimes", options),
    ]);
    if (!identityResponse.ok || !response.ok) return json({ error: "runtime access denied" }, identityResponse.status === 401 || response.status === 401 ? 401 : 403);
    const identity: unknown = await identityResponse.json();
    const userId = identity !== null && typeof identity === "object" && "id" in identity && typeof identity.id === "string" ? identity.id : null;
    const runtimes: unknown = await response.json();
    if (!userId || !Array.isArray(runtimes) || !runtimes.some((runtime: unknown) => canBrowseMachine(runtime, daemonId, userId))) return json({ error: "runtime access denied" }, 403);
  } catch {
    return json({ error: "runtime access could not be verified" }, 502);
  }

  try {
    const canonicalRoot = await realpath(root);
    const requested = params.get("path") || canonicalRoot;
    if (!path.isAbsolute(requested) || !visible(canonicalRoot, path.resolve(requested))) return json({ error: "directory is outside the browse root" }, 403);
    const current = await realpath(requested);
    if (!visible(canonicalRoot, current)) return json({ error: "directory is outside the browse root" }, 403);
    const entries = await readdir(current, { withFileTypes: true });
    const directories = await Promise.all(entries.filter((entry) => !entry.name.startsWith(".")).map(async (entry) => {
      const candidate = path.join(current, entry.name);
      if (entry.isDirectory()) return { name: entry.name, path: candidate };
      if (entry.isSymbolicLink()) {
        try {
          const target = await realpath(candidate);
          if (visible(canonicalRoot, target) && (await stat(target)).isDirectory()) return { name: entry.name, path: candidate };
        } catch { /* Broken and unreadable links are omitted. */ }
      }
      return null;
    }));
    return json({
      path: current,
      parent: current === canonicalRoot ? null : path.dirname(current),
      entries: directories.filter((entry) => entry !== null).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })),
      selectable: true,
    });
  } catch (error) {
    const denied = error instanceof Error && "code" in error && error.code === "EACCES";
    return json({ error: denied ? "directory is not readable" : "directory could not be read" }, denied ? 403 : 404);
  }
}
