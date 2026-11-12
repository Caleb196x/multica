"use client";

import { useId } from "react";
import type { AgentRuntime, LocalDirectoryExecutionMode } from "@multica/core/types";
import { Input } from "@multica/ui/components/ui/input";
import { Button } from "@multica/ui/components/ui/button";
import { useT } from "../../i18n";
import { LocalDirectoryModeOptions, type WorktreeUnavailableReason } from "./local-directory-mode-dialog";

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
  const id = useId();
  const invalidPath = !!path.trim() && !isAbsoluteDirectory(path);
  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <label htmlFor={`${id}-machine`} className="text-caption font-medium">{t(($) => $.create_project.web.directory_machine)}</label>
        <select id={`${id}-machine`} value={daemonId} onChange={(event) => onDaemonChange(event.target.value)}
          disabled={machines.length === 0}
          className="h-8 w-full rounded-md border bg-background px-2 text-caption focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <option value="" disabled>{t(($) => $.create_project.web.directory_machine_placeholder)}</option>
          {machines.map((machine) => <option key={machine.daemonId} value={machine.daemonId}>{machine.name}</option>)}
        </select>
        {machines.length === 0 && <p role="status" className="text-micro text-muted-foreground">{t(($) => $.create_project.web.directory_no_machines)}</p>}
      </div>
      <div className="space-y-1">
        <label htmlFor={`${id}-path`} className="text-caption font-medium">{t(($) => $.create_project.web.directory_path)}</label>
        <Input id={`${id}-path`} value={path} onChange={(event) => onPathChange(event.target.value)}
          placeholder={t(($) => $.create_project.web.directory_path_placeholder)}
          aria-invalid={invalidPath} aria-describedby={`${id}-hint${invalidPath ? ` ${id}-error` : ""}`}
          className="font-mono text-caption" />
        <p id={`${id}-hint`} className="text-micro text-muted-foreground">{t(($) => $.create_project.web.directory_path_hint)}</p>
        {invalidPath && <p id={`${id}-error`} role="alert" className="text-micro text-destructive">{t(($) => $.create_project.web.directory_path_absolute)}</p>}
      </div>
      <LocalDirectoryModeOptions value={mode} onChange={onModeChange} unavailableReason={unavailableReason} />
      <Button type="button" variant="ghost" size="sm" onClick={onClear}>{t(($) => $.create_project.local_clear)}</Button>
    </div>
  );
}
