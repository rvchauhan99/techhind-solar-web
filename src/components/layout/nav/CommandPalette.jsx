"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { IconSearch, IconWorldSearch } from "@tabler/icons-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { getIcon } from "@/utils/iconMapper";
import { AreaTile, CountBadge, Kbd } from "./navUi";

const MAX_RESULTS = 40;

/**
 * ⌘K / Ctrl+K / "/" jump-to-screen palette over every menu item the user can open.
 * Empty query shows recent + pinned items. Last option always opens Global Search.
 */
const itemId = (i) => i?.canonicalKey || i?.key;

export default function CommandPalette({ open, onOpenChange, items, recents, pins, countFor, onSelect, onGlobalSearch }) {
  const [query, setQuery] = useState("");
  const [sel, setSel] = useState(0);
  const listRef = useRef(null);

  // Clear on close so the next open paints with an empty query (no stale first frame).
  const handleOpenChange = (next) => {
    if (!next) {
      setQuery("");
      setSel(0);
    }
    onOpenChange?.(next);
  };

  const byKey = useMemo(() => {
    const m = new Map();
    for (const i of items || []) {
      if (!m.has(i.key)) m.set(i.key, i);
      const id = itemId(i);
      if (id && !m.has(id)) m.set(id, i);
    }
    return m;
  }, [items]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      const seen = new Set();
      return [...(recents || []), ...(pins || [])]
        .map((k) => byKey.get(k))
        .filter((i) => {
          const id = itemId(i);
          if (!id || seen.has(id)) return false;
          seen.add(id);
          return true;
        });
    }
    const words = q.split(/\s+/).filter(Boolean);
    const seen = new Set();
    return (items || [])
      .filter((i) => {
        const id = itemId(i);
        if (!id || seen.has(id)) return false;
        const hay = `${i.name} ${i.groupName} ${i.domainName} ${i.route}`.toLowerCase();
        if (!words.every((w) => hay.includes(w))) return false;
        seen.add(id);
        return true;
      })
      .sort((a, b) => Number(!a.name.toLowerCase().startsWith(q)) - Number(!b.name.toLowerCase().startsWith(q)))
      .slice(0, MAX_RESULTS);
  }, [query, items, recents, pins, byKey]);

  const total = results.length + 1; // + "Global Search" row
  const choose = (idx) => {
    if (idx < results.length) onSelect(results[idx]);
    else onGlobalSearch(query.trim());
  };

  const onKeyDown = (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSel((s) => Math.min(s + 1, total - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSel((s) => Math.max(s - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      choose(sel);
    }
  };

  useEffect(() => {
    listRef.current?.querySelector(`[data-idx="${sel}"]`)?.scrollIntoView({ block: "nearest" });
  }, [sel]);

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="top-[11vh] flex max-h-[70vh] translate-y-0 flex-col gap-0 overflow-hidden rounded-2xl p-0 shadow-2xl sm:max-w-[640px]"
      >
        <DialogTitle className="sr-only">Jump to a screen</DialogTitle>
        <div className="border-border text-muted-foreground flex items-center gap-2.5 border-b px-4 py-3.5">
          <IconSearch className="h-[18px] w-[18px] shrink-0" />
          <input
            key={open ? "cmdk-open" : "cmdk-closed"}
            autoFocus
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSel(0);
            }}
            onKeyDown={onKeyDown}
            placeholder="Jump to any screen… try “pending”, “payroll”, “stock”"
            className="text-foreground placeholder:text-muted-foreground flex-1 bg-transparent text-[15px] outline-none"
            data-testid="nav-command-input"
          />
          <Kbd>esc</Kbd>
        </div>
        <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto p-1.5" role="listbox">
          {!query.trim() && (
            <p className="text-muted-foreground px-2.5 py-2 text-[11px] font-bold tracking-[0.06em] uppercase">
              {results.length ? "Recent & pinned" : `Start typing to search all ${items.length} screens`}
            </p>
          )}
          {results.map((item, idx) => {
            const Icon = getIcon(item.domainIcon);
            const n = countFor?.(item) || 0;
            return (
              <button
                key={itemId(item)}
                type="button"
                data-idx={idx}
                role="option"
                aria-selected={idx === sel}
                onMouseMove={() => setSel(idx)}
                onClick={() => choose(idx)}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13.5px]",
                  idx === sel && "bg-[#e6f4ec] dark:bg-[#0e2b1e]"
                )}
              >
                <AreaTile hue={item.hue} size="sm">
                  <Icon className="h-[15px] w-[15px]" />
                </AreaTile>
                <span className="text-foreground truncate font-semibold">{item.name}</span>
                <span className="text-muted-foreground ml-auto shrink-0 truncate text-xs">
                  {item.domainName} › {item.groupName}
                </span>
                {n > 0 && <CountBadge n={n} />}
              </button>
            );
          })}
          {query.trim() && !results.length && (
            <p className="text-muted-foreground px-2.5 py-2 text-[11px] font-bold tracking-[0.06em] uppercase">No match</p>
          )}
          <button
            type="button"
            data-idx={results.length}
            onMouseMove={() => setSel(results.length)}
            onClick={() => choose(results.length)}
            className={cn(
              "border-border text-muted-foreground mt-1 flex w-full items-center gap-2.5 rounded-lg border-t px-2.5 py-2 text-left text-[13.5px]",
              sel === results.length && "bg-[#e6f4ec] text-[#00823b] dark:bg-[#0e2b1e]"
            )}
          >
            <IconWorldSearch className="h-4 w-4" />
            Search orders, customers & records in Global Search
          </button>
        </div>
        <div className="border-border bg-muted/40 text-muted-foreground flex gap-4 border-t px-3.5 py-2 text-[11.5px]">
          <span><Kbd>↑</Kbd> <Kbd>↓</Kbd> move</span>
          <span><Kbd>↵</Kbd> open</span>
          <span><Kbd>⌘</Kbd> <Kbd>K</Kbd> toggle</span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
