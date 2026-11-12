"use client";

import { useId } from "react";
import type { AgentRuntime, LocalDirectoryExecutionMode } from "@multica/core/types";
import { Input } from "@multica/ui/components/ui/input";
import { Button } from "@multica/ui/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@multica/ui/components/ui/select";
import { useT } from "../../i18n";
import type { WorktreeUnavailableReason } from "./local-directory-mode-options";
import { ServerDirectoryBrowser } from "./server-directory-browser";

export interface DirectoryMachine {
  daemonId: string;
  name: string;
}

export function directoryMachines(runtimes: AgentRuntime[]): DirectoryMachine[] {
  const machines = new Map<string, DirectoryMachine>();
  for (const runtime of runtimes) {
    if (runtime.runtime_mode !== "local" || runtime.status !== "online" || !runtime.daemon_id) continue;
    if (!machines.has(runtime.daemon_id)) {
      machines.set(runtime.daemon_id, {
        daemonId: runtime.daemon_id,
        name: runtime.custom_name?.trim() || runtime.device_info.split(" · ")[0]?.trim() || runtime.name,
      });
    }
  }
  return [...machines.values()];
}

export function isAbsoluteDirectory(path: string): boolean {
  return /^(?:\/|[A-Za-z]:[\\/]|\\\\)/.test(path.trim());
}

export function ServerDirectoryFields({ machines, daemonId, path, mode, unavailableReason, onDaemonChange, onPathChange, onModeChange, onClear }: {
  machines: DirectoryMachine[];
  daemonId: string;
  path: string;
  mode: LocalDirectoryExecutionMode;
  unavailableReason?: WorktreeUnavailableReason;
  onDaemonChange: (id: string) => void;
  onPathChange: (path: string) => void;
  onModeChange: (mode: LocalDirectoryExecutionMode) => void;
  onClear: () => void;
}) {
  const { t } = useT("modals");
  const { t: tProjects } = useT("projects");
  const id = useId();
  const invalidPath = !!path.trim() && !isAbsoluteDirectory(path);
  const machineItems = machines.map((machine) => ({ value: machine.daemonId, label: machine.name }));
  const modeItems = [
    { value: "in_place", label: tProjects(($) => $.resources.mode_badge_in_place) },
    { value: "worktree", label: tProjects(($) => $.resources.mode_badge_worktree) },
  ];
  return (
    <div className="space-y-3 p-1">
      <div className="space-y-1.5">
        <label htmlFor={`${id}-machine`} className="text-caption font-medium">{t(($) => $.create_project.web.directory_machine)}</label>
        <Select items={machineItems} value={daemonId || null} onValueChange={(value) => value && onDaemonChange(value)} disabled={machines.length === 0}>
          <SelectTrigger id={`${id}-machine`} size="sm" className="w-full text-caption"><SelectValue placeholder={t(($) => $.create_project.web.directory_machine_placeholder)} /></SelectTrigger>
          <SelectContent align="start" alignItemWithTrigger={false}>{machineItems.map((machine) => <SelectItem key={machine.value} value={machine.value} className="text-caption">{machine.label}</SelectItem>)}</SelectContent>
        </Select>
        {machines.length === 0 && <p role="status" className="text-micro text-muted-foreground">{t(($) => $.create_project.web.directory_no_machines)}</p>}
      </div>
      <div className="space-y-1.5">
        <label htmlFor={`${id}-path`} className="text-caption font-medium">{t(($) => $.create_project.web.directory_path)}</label>
        <div className="flex items-center gap-1.5">
          <Input id={`${id}-path`} value={path} onChange={(event) => onPathChange(event.target.value)}
          placeholder={t(($) => $.create_project.web.directory_path_placeholder)}
          aria-invalid={invalidPath} aria-describedby={`${id}-hint${invalidPath ? ` ${id}-error` : ""}`}
          className="h-7 text-caption md:text-caption" />
          <ServerDirectoryBrowser daemonId={daemonId} machineName={machines.find((machine) => machine.daemonId === daemonId)?.name ?? ""} path={isAbsoluteDirectory(path) ? path.trim() : ""} onSelect={onPathChange} />
        </div>
        <p id={`${id}-hint`} className="text-micro text-muted-foreground">{t(($) => $.create_project.web.directory_path_hint)}</p>
        {invalidPath && <p id={`${id}-error`} role="alert" className="text-micro text-destructive">{t(($) => $.create_project.web.directory_path_absolute)}</p>}
      </div>
      <div className="space-y-1.5">
        <label htmlFor={`${id}-mode`} className="text-caption font-medium">{t(($) => $.create_project.web.directory_mode)}</label>
        <Select items={modeItems} value={mode} onValueChange={(value) => { if (value === "in_place" || value === "worktree") onModeChange(value); }}>
          <SelectTrigger id={`${id}-mode`} size="sm" className="w-full text-caption"><SelectValue /></SelectTrigger>
          <SelectContent align="start" alignItemWithTrigger={false}>{modeItems.map((item) => <SelectItem key={item.value} value={item.value} disabled={item.value === "worktree" && unavailableReason !== undefined} className="text-caption">{item.label}</SelectItem>)}</SelectContent>
        </Select>
        <p className="text-micro text-muted-foreground">{mode === "worktree" ? t(($) => $.create_project.web.directory_mode_worktree_hint) : t(($) => $.create_project.web.directory_mode_direct_hint)}</p>
        {unavailableReason && <p className="text-micro text-muted-foreground">{unavailableReason === "not_git" ? tProjects(($) => $.resources.mode_worktree_needs_git) : tProjects(($) => $.resources.mode_worktree_needs_server_upgrade)}</p>}
      </div>
      <div className="flex justify-end border-t pt-2"><Button type="button" variant="ghost" size="xs" onClick={onClear}>{t(($) => $.create_project.local_clear)}</Button></div>
    </div>
  );
}
