import { queryOptions } from "@tanstack/react-query";
import { api } from "../api";

export function serverDirectoriesOptions(wsId: string, daemonId: string, path: string) {
  return queryOptions({
    queryKey: ["server-directories", wsId, daemonId, path],
    queryFn: ({ signal }) => api.listServerDirectories(daemonId, path, signal),
    staleTime: 5000,
    retry: false,
  });
}
