import { browseServerDirectories } from "@/platform/server-directories";

export const runtime = "nodejs";

export async function GET(request: Request): Promise<Response> {
  return browseServerDirectories(request);
}
