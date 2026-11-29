"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { IconChevronDown, IconClock, IconSearch, IconStar, IconStarFilled, IconX } from "@tabler/icons-react";
import { cn } from "@/lib/utils";
import { getIcon } from "@/utils/iconMapper";
import { useNav } from "./NavContext";
import { AreaTile, CountBadge } from "./navUi";

function NavItem({ item, active, pinned, count, onTogglePin, onClick }) {
  return (
    <div className="group relative">
      {active && <span className="absolute top-[7px] bottom-[7px] -left-2.5 w-[3px] rounded-r-[3px] bg-[#00823b]" aria-hidden />}
      <Link
        href={item.route}
        prefetch={false}
        onClick={onClick}
        title={item.name}
        aria-current={active ? "page" : undefined}
        data-testid="nav-item"
        className={cn(
          "flex w-full items-center gap-2 rounded-lg py-[7px] pr-8 pl-2.5 text-[13.5px] transition-colors",
          active
            ? "bg-[#e6f4ec] font-[650] text-[#00823b] dark:bg-[#0e2b1e]"
            : "text-muted-foreground hover:bg-muted hover:text-foreground font-[550]"
        )}
      >
        <span className="min-w-0 flex-1 truncate">{item.name}</span>
        <CountBadge n={count} />
      </Link>
      <button
        type="button"
        onClick={() => onTogglePin(item.canonicalKey)}
        aria-label={pinned ? `Unpin ${item.name}` : `Pin ${item.name}`}
        title={pinned ? "Unpin" : "Pin"}
        className={cn(
          "absolute top-1/2 right-2 grid -translate-y-1/2 place-items-center rounded-[5px] p-0.5 transition-opacity",
          pinned ? "text-[#e8a317] opacity-100" : "text-muted-foreground opacity-0 group-hover:opacity-100 hover:text-[#e8a317] focus:opacity-100"
        )}
      >
        {pinned ? <IconStarFilled className="h-3.5 w-3.5" /> : <IconStar className="h-3.5 w-3.5" />}
      </button>
    </div>
  );
}

function GroupHeader({ title, count, closed, onToggle, icon }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={onToggle ? !closed : undefined}
      className="text-muted-foreground flex w-full items-center gap-1.5 px-2 py-1.5 text-[11px] font-bold tracking-[0.07em] uppercase"
    >
      {icon || <IconChevronDown className={cn("h-3 w-3 transition-transform duration-200", closed && "-rotate-90")} />}
      <span className="truncate">{title}</span>
      {count != null && <em className="ml-auto font-semibold tracking-normal not-italic normal-case">{count}</em>}
    </button>
  );
}

/** Context panel for the selected rail area. */
export default function SidebarPanel({ onNavigate }) {
  const { selectedDomain: domain, panelItems, activeItem, pins, collapsedGroups, togglePin, toggleGroup, countFor, setSelectedKey } = useNav();
  const [filter, setFilter] = useState("");
  const q = filter.trim().toLowerCase();
  const pinSet = useMemo(() => new Set(pins), [pins]);
  const pinnedItems = useMemo(() => {
    const byCanon = new Map();
    for (const i of panelItems) if (!i.crossLink && !byCanon.has(i.canonicalKey)) byCanon.set(i.canonicalKey, i);
    return pins.map((k) => byCanon.get(k)).filter(Boolean);
  }, [pins, panelItems]);

  const groups = useMemo(() => {
    if (!domain) return [];
    return domain.groups
      .map((g) => ({ ...g, items: q ? g.items.filter((i) => i.name.toLowerCase().includes(q)) : g.items }))
      .filter((g) => g.items.length);
  }, [domain, q]);

  if (!domain) {
    return <div className="text-muted-foreground p-4 text-sm">No menu access assigned to your role.</div>;
  }

  const DomainIcon = getIcon(domain.icon);
  const renderItem = (item, inPinned) => (
    <NavItem
      key={(inPinned ? "pin:" : "") + item.key}
      item={item}
      active={!inPinned && item.key === activeItem?.key}
      pinned={pinSet.has(item.canonicalKey)}
      count={countFor(item)}
      onTogglePin={togglePin}
      onClick={() => {
        if (!inPinned) setSelectedKey(domain.key);
        onNavigate?.();
      }}
    />
  );

  return (
    <div className="flex h-full min-w-0 flex-col" data-testid="nav-panel">
      <div className="px-4 pt-4 pb-2.5">
        <div className="flex items-center gap-2.5">
          <AreaTile hue={domain.hue}>
            <DomainIcon className="h-[17px] w-[17px]" />
          </AreaTile>
          <div className="min-w-0">
            <h2 className="text-foreground truncate text-[15px] leading-tight font-bold tracking-[-0.01em]">{domain.name}</h2>
            <small className="text-muted-foreground mt-px block text-[11.5px] leading-[1.35] font-medium">
              {domain.blurb ? `${domain.blurb} · ` : ""}
              {domain.count} screens
            </small>
          </div>
        </div>
        <label className="border-border bg-muted/50 text-muted-foreground mt-3 flex items-center gap-2 rounded-[9px] border px-2.5 py-[7px]">
          <IconSearch className="h-[15px] w-[15px] shrink-0" />
          <input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && setFilter("")}
            placeholder="Filter this section…"
            className="text-foreground placeholder:text-muted-foreground min-w-0 flex-1 bg-transparent text-[13px] outline-none"
            data-testid="nav-panel-filter"
          />
          {filter && (
            <button type="button" onClick={() => setFilter("")} aria-label="Clear filter">
              <IconX className="h-3.5 w-3.5" />
            </button>
          )}
        </label>
      </div>

      <nav className="custom-scrollbar flex-1 overflow-y-auto px-2.5 pb-4">
        {!q && pinnedItems.length > 0 && (
          <section className="mt-1">
            <GroupHeader title="Pinned" icon={<IconStar className="h-3 w-3" />} />
            <div>{pinnedItems.map((i) => renderItem(i, true))}</div>
          </section>
        )}

        {groups.map((g) => {
          const closed = !q && !!collapsedGroups[`${domain.key}|${g.key}`];
          return (
            <section key={g.key} className="mt-2.5">
              <GroupHeader title={g.name} count={g.items.length} closed={closed} onToggle={() => toggleGroup(`${domain.key}|${g.key}`)} />
              {!closed && <div>{g.items.map((i) => renderItem(i, false))}</div>}
            </section>
          );
        })}

        {q && !groups.length && (
          <p className="text-muted-foreground px-2.5 py-1.5 text-xs">No match in {domain.name}. Press ⌘K to search everywhere.</p>
        )}
      </nav>

      <div className="border-border text-muted-foreground flex items-center gap-2.5 border-t px-3.5 py-2.5 text-xs">
        <IconClock className="h-3.5 w-3.5 shrink-0" />
        Menu shows only what your role can access
      </div>
    </div>
  );
}
