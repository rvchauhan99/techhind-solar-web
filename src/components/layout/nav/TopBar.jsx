"use client";

/**
 * Desktop top bar above every page: panel toggle, [back] breadcrumb + page description, branch, ⌘K search,
 * full screen, notifications. Pages don't render their own title — they register it with
 * `usePageHeader` (see NavContext) and it shows here.
 */
import { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconArrowLeft, IconBell, IconChevronRight, IconClock, IconLayoutSidebar, IconMaximize, IconSearch } from "@tabler/icons-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { getIcon } from "@/utils/iconMapper";
import { useNotifications } from "@/context/NotificationContext";
import NotificationPanel from "@/components/notifications/NotificationPanel";
import { useNav } from "./NavContext";
import { AreaTile, CountBadge, Kbd } from "./navUi";
import BranchSwitcher from "./BranchSwitcher";

const iconBtn = "text-muted-foreground hover:bg-muted relative grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[9px] transition-colors";
const same = (a, b) => String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();

function Sep() {
  return <IconChevronRight className="h-[13px] w-[13px] shrink-0 opacity-50" aria-hidden />;
}

export default function TopBar({ collapsed, onToggleCollapse, onEnterFocusFullscreen }) {
  const pathname = usePathname();
  const { unreadCount } = useNotifications();
  const [notifOpen, setNotifOpen] = useState(false);
  const { activeItem, pageHeader, setPaletteOpen, items, recents, goTo, countFor } = useNav();
  // Recent screens live in a top-bar menu (no extra row), so page content keeps the full height.
  const recentItems = useMemo(() => {
    const byKey = new Map(items.map((i) => [i.key, i]));
    return recents.map((k) => byKey.get(k)).filter((i) => i && i.key !== activeItem?.canonicalKey);
  }, [items, recents, activeItem?.canonicalKey]);

  const subtitle = pageHeader?.subtitle;
  // Record / form context (e.g. "Edit Order - 1234") as an extra crumb when it adds information.
  const crumb = pageHeader?.crumb;
  const extraCrumb = activeItem && crumb && !same(crumb, activeItem.name) ? crumb : null;
  const fallbackTitle = !activeItem ? crumb || pageHeader?.title || (pathname === "/home" ? "Home" : "") : null;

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

        {pageHeader?.backHref && (
          <Link
            href={pageHeader.backHref}
            className={iconBtn}
            aria-label={`Back to ${pageHeader.backLabel || "list"}`}
            title={`Back to ${pageHeader.backLabel || "list"}`}
            data-testid="page-back"
          >
            <IconArrowLeft className="h-[18px] w-[18px]" />
          </Link>
        )}

        <div className="flex min-w-0 flex-1 items-baseline gap-3">
          <nav aria-label="Breadcrumb" className="text-muted-foreground flex min-w-0 shrink items-center gap-1.5 text-[13.5px] font-semibold">
            {activeItem ? (
              <>
                <span className="truncate">{activeItem.domainName}</span>
                <Sep />
                <span className="truncate">{activeItem.groupName}</span>
                <Sep />
                <b className={extraCrumb ? "truncate" : "text-foreground truncate"} data-testid="page-title">
                  {extraCrumb && pageHeader?.backHref ? (
                    <Link href={pageHeader.backHref} className="hover:text-foreground">{activeItem.name}</Link>
                  ) : (
                    activeItem.name
                  )}
                </b>
                {extraCrumb && (
                  <>
                    <Sep />
                    <b className="text-foreground truncate" data-testid="page-record-title">{extraCrumb}</b>
                  </>
                )}
              </>
            ) : (
              <b className="text-foreground truncate" data-testid="page-title">{fallbackTitle}</b>
            )}
          </nav>
          {subtitle ? (
            <span
              className="text-muted-foreground hidden min-w-0 truncate text-xs font-medium xl:block"
              title={typeof subtitle === "string" ? subtitle : undefined}
              data-testid="page-subtitle"
            >
              {subtitle}
            </span>
          ) : null}
        </div>

        <BranchSwitcher />

        <button
          type="button"
          onClick={() => setPaletteOpen(true)}
          className="border-border bg-muted/50 text-muted-foreground flex w-[300px] shrink-0 cursor-pointer items-center gap-2.5 rounded-[10px] border px-3 py-[7px] text-[13px] 2xl:w-[340px]"
          data-testid="nav-command-open"
        >
          <IconSearch className="h-4 w-4" />
          <span className="truncate">Search screens, orders, customers…</span>
          <span className="ml-auto"><Kbd>⌘K</Kbd></span>
        </button>

        <DropdownMenu>
          <DropdownMenuTrigger className={iconBtn} aria-label="Recent screens" title="Recent screens" data-testid="nav-recent">
            <IconClock className="h-[18px] w-[18px]" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-80">
            <DropdownMenuGroup>
              <DropdownMenuLabel>Recent screens</DropdownMenuLabel>
              {recentItems.length === 0 && (
                <p className="text-muted-foreground px-2 py-1.5 text-xs">Screens you open will appear here.</p>
              )}
              {recentItems.map((i) => {
                const Icon = getIcon(i.domainIcon);
                return (
                  <DropdownMenuItem key={i.key} onClick={() => goTo(i)} className="flex cursor-pointer items-center gap-2.5">
                    <AreaTile hue={i.hue} size="sm">
                      <Icon className="h-[14px] w-[14px]" />
                    </AreaTile>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold">{i.name}</span>
                      <span className="text-muted-foreground block truncate text-[11px]">{i.domainName} › {i.groupName}</span>
                    </span>
                    <CountBadge n={countFor(i)} />
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>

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

      <NotificationPanel open={notifOpen} onClose={() => setNotifOpen(false)} />
    </div>
  );
}
