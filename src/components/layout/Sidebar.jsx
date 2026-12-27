"use client";

/**
 * Dual-rail sidebar: icon rail of areas (root modules) + context panel (groups → screens).
 * Menu data = user.modules from /auth/profile (RBAC-filtered, DB-driven). See nav/navModel.js.
 * Design: docs/design/navigation-redesign/idea-A-dual-rail-context-panel.html
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { IconSettings, IconLogout, IconBrandGooglePlay, IconLifebuoy, IconHelp } from "@tabler/icons-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { PLAY_STORE_APP_URL } from "@/lib/appStoreLinks";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";
import { getIcon } from "@/utils/iconMapper";
import { useNav } from "@/components/layout/nav/NavContext";
import SidebarPanel from "@/components/layout/nav/SidebarPanel";
import { Kbd } from "@/components/layout/nav/navUi";

function useIsDesktop() {
  const [isDesktop, setIsDesktop] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const handler = () => setIsDesktop(mq.matches);
    handler();
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);
  return isDesktop;
}

const railBtn =
  "relative grid h-[46px] w-[46px] shrink-0 place-items-center rounded-xl text-[#9fb2d0] transition-colors hover:bg-white/[0.08] hover:text-white";

const SHORTCUTS = [
  [["⌘", "K"], "Jump to any screen"],
  [["/"], "Open search"],
  [["Ctrl", "⇧", "F"], "Full screen"],
  [["Esc"], "Close / exit full screen"],
];

export default function Sidebar({
  setSidebarOpen,
  collapsed = false,
  onToggleCollapse = () => { },
}) {
  const { logout } = useAuth();
  const router = useRouter();
  const isDesktop = useIsDesktop();
  const { user, domains, selectedDomain, setSelectedKey, domainHasCounts, supportEnabled } = useNav();
  const [showLogoutDialog, setShowLogoutDialog] = useState(false);
  const [tip, setTip] = useState(null); // { text, top }
  const showCollapsed = collapsed && isDesktop;

  const closeDrawer = () => setSidebarOpen?.(false);
  const openDomain = (key) => {
    setSelectedKey(key);
    if (showCollapsed) onToggleCollapse(); // click / touch while collapsed: open the panel
  };
  const showTip = (e, text) => {
    const r = e.currentTarget.getBoundingClientRect();
    setTip({ text, top: r.top + r.height / 2 });
  };
  const hideTip = () => setTip(null);
  const initial = user?.name?.[0]?.toUpperCase() || user?.email?.[0]?.toUpperCase() || "U";

  return (
    <aside className="flex h-dvh w-full overflow-hidden" data-testid="app-sidebar">
      {/* ── Rail ── */}
      <div className="flex h-full w-17 shrink-0 flex-col items-center bg-[#0f2542] py-3">
        <Link
          href="/home"
          onClick={closeDrawer}
          onMouseEnter={(e) => showTip(e, "Home")}
          onMouseLeave={hideTip}
          aria-label="Home"
          data-testid="nav-home"
          className="mb-2.5 grid h-[38px] w-[38px] shrink-0 place-items-center rounded-[11px] bg-gradient-to-br from-[#00a64b] to-[#00823b] text-[15px] font-extrabold text-white shadow-[0_4px_14px_rgba(0,130,59,0.45)]"
        >
          TH
        </Link>

        <nav
          className="flex min-h-0 w-full flex-1 flex-col items-center gap-1 overflow-x-hidden overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:w-0"
          aria-label="Modules"
          onScroll={hideTip}
        >
          {domains.map((d) => {
            const Icon = getIcon(d.icon);
            const on = !showCollapsed && selectedDomain?.key === d.key;
            const onRail = selectedDomain?.key === d.key;
            return (
              <button
                key={d.key}
                type="button"
                aria-label={d.name}
                aria-current={onRail ? "true" : undefined}
                onClick={() => openDomain(d.key)}
                onMouseEnter={(e) => showTip(e, d.name)}
                onMouseLeave={hideTip}
                data-testid={`nav-domain-${d.key}`}
                className={cn(railBtn, (on || onRail) && "bg-white/[0.12] text-white")}
              >
                {onRail && <span className="absolute top-[11px] bottom-[11px] left-[-11px] w-[3px] rounded-r-[3px] bg-[#2ed573]" aria-hidden />}
                <Icon className="h-[21px] w-[21px]" />
                {!onRail && domainHasCounts(d) && (
                  <i className="absolute top-2 right-2 h-2 w-2 rounded-full border-2 border-[#0f2542] bg-[#ff6b6b]" aria-hidden />
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex shrink-0 flex-col items-center gap-1 pt-2">
          <DropdownMenu>
            <DropdownMenuTrigger
              className={railBtn}
              aria-label="Help & shortcuts"
              onMouseEnter={(e) => showTip(e, "Help & shortcuts")}
              onMouseLeave={hideTip}
            >
              <IconHelp className="h-[21px] w-[21px]" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" side="right" className="w-64">
              <DropdownMenuGroup>
                <DropdownMenuLabel>Keyboard shortcuts</DropdownMenuLabel>
                {SHORTCUTS.map(([keys, label]) => (
                  <div key={label} className="flex items-center justify-between px-2 py-1.5 text-sm">
                    <span>{label}</span>
                    <span className="flex gap-1">{keys.map((k) => <Kbd key={k}>{k}</Kbd>)}</span>
                  </div>
                ))}
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <p className="text-muted-foreground px-2 py-1.5 text-xs">Hover a screen and click ☆ to pin it.</p>
            </DropdownMenuContent>
          </DropdownMenu>

          <DropdownMenu>
            <DropdownMenuTrigger
              className="mt-1.5 grid h-9 w-9 place-items-center rounded-full bg-[#00823b] text-xs font-bold text-white ring-offset-2 ring-offset-[#0f2542] hover:ring-2 hover:ring-white/30"
              aria-label="Account menu"
              onMouseEnter={(e) => showTip(e, user?.name || user?.email || "Account")}
              onMouseLeave={hideTip}
            >
              {initial}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" side="right" className="w-56">
              <div className="px-2 py-1.5">
                <p className="truncate text-sm font-medium">{user?.name || "User"}</p>
                <p className="text-muted-foreground truncate text-xs">{user?.email || ""}</p>
              </div>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => router.push("/user-profile")} className="flex cursor-pointer items-center gap-1.5">
                <IconSettings className="h-4 w-4" />
                <span>Profile</span>
              </DropdownMenuItem>
              {supportEnabled && (
                <DropdownMenuItem
                  onClick={() => router.push("/support-tickets")}
                  className="flex cursor-pointer items-center gap-1.5"
                  data-testid={showCollapsed ? "nav-support-tickets" : "nav-support-tickets-expanded"}
                >
                  <IconLifebuoy className="h-4 w-4" />
                  <span>Support tickets</span>
                </DropdownMenuItem>
              )}
              <DropdownMenuItem
                onClick={() => window.open(PLAY_STORE_APP_URL, "_blank", "noopener,noreferrer")}
                className="flex cursor-pointer items-center gap-1.5"
              >
                <IconBrandGooglePlay className="h-4 w-4" />
                <span>Download App</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setShowLogoutDialog(true)} variant="destructive">
                <IconLogout className="h-4 w-4" />
                <span>Logout</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Rail tooltip (fixed so the scrolling rail cannot clip it) */}
      {tip && isDesktop && (
        <span
          role="tooltip"
          style={{ top: tip.top }}
          className="pointer-events-none fixed left-[72px] z-[1200] -translate-y-1/2 rounded-[7px] bg-[#0b1626] px-2.5 py-[5px] text-xs font-semibold whitespace-nowrap text-white shadow-lg"
        >
          {tip.text}
        </span>
      )}

      {/* ── Context panel ── */}
      {!showCollapsed && (
        <div className="bg-background border-border min-w-0 flex-1 border-r">
          <SidebarPanel key={selectedDomain?.key || "none"} onNavigate={closeDrawer} />
        </div>
      )}

      <AlertDialog open={showLogoutDialog} onOpenChange={setShowLogoutDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Logout Confirmation</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to logout? You will need to login again to access your account.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                logout();
                setShowLogoutDialog(false);
              }}
              variant="destructive"
            >
              Logout
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </aside>
  );
}
