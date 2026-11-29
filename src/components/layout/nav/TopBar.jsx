"use client";

/** Desktop top bar above every page: panel toggle, breadcrumb, ⌘K search, full screen, notifications, recents. */
import { useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { IconBell, IconChevronRight, IconLayoutSidebar, IconMaximize, IconSearch } from "@tabler/icons-react";
import { useNotifications } from "@/context/NotificationContext";
import NotificationPanel from "@/components/notifications/NotificationPanel";
import { useNav } from "./NavContext";
import { Kbd } from "./navUi";

const iconBtn = "text-muted-foreground hover:bg-muted relative grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[9px] transition-colors";

export default function TopBar({ collapsed, onToggleCollapse, onEnterFocusFullscreen }) {
  const pathname = usePathname();
  const { unreadCount } = useNotifications();
  const [notifOpen, setNotifOpen] = useState(false);
  const { activeItem, items, recents, setPaletteOpen, goTo } = useNav();

  const recentItems = useMemo(() => {
    const byKey = new Map(items.map((i) => [i.key, i]));
    return recents.map((k) => byKey.get(k)).filter(Boolean);
  }, [items, recents]);

  return (
    <div className="hidden shrink-0 lg:block" data-testid="nav-topbar">
      <header className="bg-background border-border flex h-14 items-center gap-3 border-b px-5">
        <button
          type="button"
          className={iconBtn}
          onClick={onToggleCollapse}
          aria-label={collapsed ? "Expand menu panel" : "Collapse menu panel"}
          title={collapsed ? "Expand menu panel" : "Collapse menu panel"}
        >
          <IconLayoutSidebar className="h-[18px] w-[18px]" />
        </button>

        <nav aria-label="Breadcrumb" className="text-muted-foreground flex min-w-0 items-center gap-1.5 text-[13.5px] font-semibold">
          {activeItem ? (
            <>
              <span className="truncate">{activeItem.domainName}</span>
              <IconChevronRight className="h-[13px] w-[13px] shrink-0 opacity-50" />
              <span className="truncate">{activeItem.groupName}</span>
              <IconChevronRight className="h-[13px] w-[13px] shrink-0 opacity-50" />
              <b className="text-foreground truncate">{activeItem.name}</b>
            </>
          ) : (
            <b className="text-foreground truncate">{pathname === "/home" ? "Home" : ""}</b>
          )}
        </nav>

        <button
          type="button"
          onClick={() => setPaletteOpen(true)}
          className="border-border bg-muted/50 text-muted-foreground ml-auto flex w-[340px] shrink-0 cursor-pointer items-center gap-2.5 rounded-[10px] border px-3 py-[7px] text-[13px]"
          data-testid="nav-command-open"
        >
          <IconSearch className="h-4 w-4" />
          <span className="truncate">Search screens, orders, customers…</span>
          <span className="ml-auto"><Kbd>⌘K</Kbd></span>
        </button>

        <button type="button" className={iconBtn} onClick={onEnterFocusFullscreen} aria-label="Full screen" title="Full screen (Ctrl+Shift+F)">
          <IconMaximize className="h-[18px] w-[18px]" />
        </button>
        <button type="button" className={iconBtn} onClick={() => setNotifOpen(true)} aria-label="Notifications" title="Notifications">
          <IconBell className="h-[18px] w-[18px]" />
          {unreadCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-medium text-white">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </button>
      </header>

      {recentItems.length > 0 && (
        <div className="flex gap-1.5 overflow-x-auto px-6 pt-2.5 [scrollbar-width:none]" aria-label="Recent screens">
          {recentItems.map((i) => (
            <button
              key={i.key}
              type="button"
              onClick={() => goTo(i)}
              className="border-border bg-background text-muted-foreground flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold whitespace-nowrap hover:border-[#00823b] hover:text-[#00823b]"
            >
              {i.name}
              <small className="text-muted-foreground/80 font-medium">{i.domainName}</small>
            </button>
          ))}
        </div>
      )}

      <NotificationPanel open={notifOpen} onClose={() => setNotifOpen(false)} />
    </div>
  );
}
