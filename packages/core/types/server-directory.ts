export interface ServerDirectoryListing {
  path: string;
  parent: string | null;
  entries: Array<{ name: string; path: string }>;
  selectable: boolean;
}
