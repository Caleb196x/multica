"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useWorkspaceId } from "@multica/core/hooks";
import { serverDirectoriesOptions } from "@multica/core/runtimes";
import { ArrowUp, ChevronRight, FolderOpen } from "@multica/ui/icons";
import { Button } from "@multica/ui/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@multica/ui/components/ui/dialog";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@multica/ui/components/ui/command";
import { useT } from "../../i18n";

function DirectoryContents({ daemonId, initialPath, onSelect }: {
  daemonId: string;
  initialPath: string;
  onSelect: (path: string) => void;
}) {
  const { t } = useT("modals");
  const wsId = useWorkspaceId();
  const [location, setLocation] = useState(initialPath);
  const [search, setSearch] = useState("");
  const { data, isPending, isError, refetch } = useQuery(serverDirectoriesOptions(wsId, daemonId, location));
  const navigate = (path: string) => { setLocation(path); setSearch(""); };
  return (
    <>
      <div className="flex min-w-0 items-center gap-1 border-y px-3 py-2">
        <Button type="button" variant="ghost" size="icon-xs" aria-label={t(($) => $.create_project.web.directory_browser_root)} onClick={() => navigate("")}><FolderOpen className="size-3.5" /></Button>
        <Button type="button" variant="ghost" size="icon-xs" aria-label={t(($) => $.create_project.web.directory_browser_up)} disabled={!data?.parent || isPending} onClick={() => data?.parent && navigate(data.parent)}><ArrowUp className="size-3.5" /></Button>
        <span className="min-w-0 truncate px-1 text-caption text-muted-foreground" title={data?.path || location}>{data?.path || location || t(($) => $.create_project.web.directory_browser_root)}</span>
      </div>
      {isPending ? (
        <div role="status" className="flex h-64 items-center justify-center text-caption text-muted-foreground">{t(($) => $.create_project.web.directory_browser_loading)}</div>
      ) : isError || !data?.path ? (
        <div role="alert" className="flex h-64 flex-col items-center justify-center gap-3 px-4 text-center text-caption text-muted-foreground">
          <p>{t(($) => $.create_project.web.directory_browser_error)}</p>
          <Button type="button" variant="outline" size="sm" onClick={() => void refetch()}>{t(($) => $.create_project.web.directory_browser_retry)}</Button>
        </div>
      ) : (
        <Command className="rounded-none! p-0">
          <CommandInput value={search} onValueChange={setSearch} placeholder={t(($) => $.create_project.web.directory_browser_search)} className="text-caption" />
          <CommandList className="h-60 max-h-60 p-1.5">
            <CommandEmpty className="py-8 text-center text-caption text-muted-foreground">{t(($) => $.create_project.web.directory_browser_empty)}</CommandEmpty>
            {data.entries.map((entry) => (
              <CommandItem key={entry.path} value={entry.name} onSelect={() => navigate(entry.path)} className="gap-2 px-2 py-1.5 text-caption">
                <FolderOpen className="size-3.5 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1 truncate">{entry.name}</span>
                <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      )}
      <DialogFooter className="mx-0 mb-0 items-center border-t px-4 py-3">
        {data?.path && !data.selectable && !isError && <p className="mr-auto text-micro text-muted-foreground">{t(($) => $.create_project.web.directory_browser_root_hint)}</p>}
        <DialogClose render={<Button type="button" variant="ghost" size="sm" />}>{t(($) => $.common.cancel)}</DialogClose>
        <Button type="button" size="sm" disabled={isPending || isError || !data?.selectable || !data.path} onClick={() => data && onSelect(data.path)}>{t(($) => $.create_project.web.directory_browser_select)}</Button>
      </DialogFooter>
    </>
  );
}

export function ServerDirectoryBrowser({ daemonId, machineName, path, onSelect }: {
  daemonId: string;
  machineName: string;
  path: string;
  onSelect: (path: string) => void;
}) {
  const { t } = useT("modals");
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button type="button" variant="outline" size="sm" className="shrink-0 text-caption" disabled={!daemonId}><FolderOpen className="size-3.5" />{t(($) => $.create_project.web.directory_browse)}</Button>} />
      <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-lg" aria-describedby={undefined}>
        <DialogHeader className="px-4 py-3">
          <DialogTitle className="text-body font-medium">{t(($) => $.create_project.web.directory_browser_title, { machine: machineName })}</DialogTitle>
        </DialogHeader>
        {open && <DirectoryContents daemonId={daemonId} initialPath={path} onSelect={(selected) => { onSelect(selected); setOpen(false); }} />}
      </DialogContent>
    </Dialog>
  );
}
