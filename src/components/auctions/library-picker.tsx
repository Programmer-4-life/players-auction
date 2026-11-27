"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Avatar } from "@/components/common/avatar";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect } from "@/components/ui/input";
import { cn, formatMoney } from "@/lib/utils";

export interface PickItem {
  id: string;
  name: string;
  subtitle?: string;
  group?: string;
  imageUrl?: string | null;
  color?: string;
  price?: number;
  disabled?: boolean;
}

/** Searchable multi-select list used to pick teams/players from the library. */
export function LibraryPicker({
  items,
  selected,
  onChange,
  groupLabel = "Category",
  emptyText = "Nothing to pick",
  maxHeight = "max-h-[420px]",
}: {
  items: PickItem[];
  selected: Set<string>;
  onChange: (s: Set<string>) => void;
  groupLabel?: string;
  emptyText?: string;
  maxHeight?: string;
}) {
  const [q, setQ] = useState("");
  const [group, setGroup] = useState("");
  const groups = useMemo(() => [...new Set(items.map((i) => i.group).filter(Boolean))] as string[], [items]);
  const visible = items.filter((i) => (!q || i.name.toLowerCase().includes(q.toLowerCase())) && (!group || i.group === group));
  const selectable = visible.filter((i) => !i.disabled);
  const allSelected = selectable.length > 0 && selectable.every((i) => selected.has(i.id));

  if (!items.length) return <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">{emptyText}</p>;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-48 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Search…" className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {groups.length > 1 && (
          <NativeSelect className="w-40" value={group} onChange={(e) => setGroup(e.target.value)} aria-label={groupLabel}>
            <option value="">All {groupLabel.toLowerCase()}</option>
            {groups.map((g) => (
              <option key={g}>{g}</option>
            ))}
          </NativeSelect>
        )}
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            const next = new Set(selected);
            selectable.forEach((i) => (allSelected ? next.delete(i.id) : next.add(i.id)));
            onChange(next);
          }}
        >
          {allSelected ? "Deselect" : "Select"} {visible.length === items.length ? "all" : "shown"}
        </Button>
      </div>
      <p className="text-xs font-semibold text-muted-foreground">
        {selected.size} of {items.length} selected
      </p>
      <div className={cn("grid gap-1.5 overflow-y-auto rounded-lg border p-1.5 sm:grid-cols-2", maxHeight)}>
        {visible.map((i) => {
          const on = selected.has(i.id);
          return (
            <label
              key={i.id}
              className={cn(
                "flex cursor-pointer items-center gap-3 rounded-md border border-transparent px-2.5 py-2 transition-colors hover:bg-muted",
                on && "border-accent/50 bg-accent/10",
                i.disabled && "cursor-not-allowed opacity-50",
              )}
            >
              <input
                type="checkbox"
                className="accent-amber-500"
                checked={on}
                disabled={i.disabled}
                onChange={() => {
                  const next = new Set(selected);
                  if (on) next.delete(i.id);
                  else next.add(i.id);
                  onChange(next);
                }}
              />
              <Avatar src={i.imageUrl} name={i.name} color={i.color} className="size-8" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{i.name}</p>
                {i.subtitle && <p className="truncate text-xs text-muted-foreground">{i.subtitle}</p>}
              </div>
              {i.price !== undefined && <span className="text-xs font-semibold tabular">{formatMoney(i.price)}</span>}
            </label>
          );
        })}
        {visible.length === 0 && <p className="col-span-full p-4 text-center text-sm text-muted-foreground">No matches</p>}
      </div>
    </div>
  );
}
