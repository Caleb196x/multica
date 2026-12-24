"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { ApiError } from "@multica/core/api";
import { issueKeys, issuePrerequisitesOptions, useSetIssuePrerequisite } from "@multica/core/issues";
import { searchIssues } from "@multica/core/search-index";
import type { Issue } from "@multica/core/types";
import { Button } from "@multica/ui/components/ui/button";
import { Loader2, Plus } from "@multica/ui/icons";
import { useDebouncedValue } from "../../../common/use-debounced-value";
import { useT } from "../../../i18n";
import { PickerEmpty, PickerItem, PropertyPicker } from "./property-picker";

export function PrerequisitePicker({
  wsId, issueId, issues, defaultOpen,
}: {
  wsId: string;
  issueId: string;
  issues: Issue[];
  defaultOpen: boolean;
}) {
  const { t } = useT("issues");
  const { t: modal } = useT("modals");
  const [open, setOpen] = useState(defaultOpen);
  const [query, setQuery] = useState("");
  const q = useDebouncedValue(query.trim(), 250);
  const prerequisites = useQuery(issuePrerequisitesOptions(wsId, issueId));
  const update = useSetIssuePrerequisite(wsId, issueId);
  const search = useQuery({
    queryKey: [...issueKeys.all(wsId), "prerequisite-candidates", q],
    queryFn: ({ signal }) => searchIssues({ q, limit: 30, include_closed: true, signal }),
    enabled: open && !!q,
  });
  if (prerequisites.isError) {
    return (
      <Button variant="ghost" size="sm" onClick={() => void prerequisites.refetch()}>
        {t(($) => $.detail.section_load_failed_retry)}
      </Button>
    );
  }
  const selected = prerequisites.data ?? [];
  const ids = new Set(selected.map((item) => item.id));
  const candidates = (query.trim() ? search.data?.issues ?? [] : issues)
    .filter((item) => item.id !== issueId && item.workspace_id === wsId);
  const rows = query.trim() ? candidates : [
    ...selected,
    ...candidates.filter((item) => !ids.has(item.id)).slice(0, 30),
  ];
  const label = t(($) => $.detail.prop_prerequisites);
  return (
    <PropertyPicker
      open={open}
      onOpenChange={setOpen}
      align="start"
      width="w-80 max-w-[90vw]"
      searchable
      searchPlaceholder={modal(($) => $.issue_picker.search_placeholder)}
      onSearchChange={setQuery}
      trigger={
        <span className="flex min-w-0 flex-col items-start gap-1 text-caption">
          <span className="sr-only">{label}</span>
          {selected.length ? selected.map((item) => (
            <span key={item.id} className="max-w-full truncate" title={item.title}>
              <span className="text-muted-foreground">{item.identifier}</span> {item.title}
            </span>
          )) : <Plus className="size-3.5 text-muted-foreground" />}
        </span>
      }
    >
      {prerequisites.isPending || query.trim() !== q || (q && search.isPending) ? (
        <Loader2 className="mx-auto my-3 size-4 animate-spin" />
      ) : q && search.isError ? (
        <Button variant="ghost" size="sm" onClick={() => void search.refetch()}>
          {t(($) => $.detail.section_load_failed_retry)}
        </Button>
      ) : rows.length ? rows.map((item) => (
        <PickerItem
          key={item.id}
          selected={ids.has(item.id)}
          disabled={update.isPending}
          truncationTooltip={item.title}
          onClick={() => update.mutate(
            { prerequisiteId: item.id, selected: !ids.has(item.id) },
            { onError: (error) => toast.error(error instanceof ApiError && error.status === 409
              ? t(($) => $.detail.prerequisite_cycle)
              : t(($) => $.detail.update_failed)) },
          )}
        >
          <span className="shrink-0 text-muted-foreground">{item.identifier}</span>
          <span className="truncate">{item.title}</span>
        </PickerItem>
      )) : <PickerEmpty />}
    </PropertyPicker>
  );
}
