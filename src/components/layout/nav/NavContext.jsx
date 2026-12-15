"use client";

/** Shared navigation state for the rail, context panel, top bar and ⌘K palette. */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { useBranch } from "@/context/BranchContext";
import { getSupportStatus } from "@/services/supportTicketsService";
import { normalizePath } from "@/lib/permissionUtils";
import { buildNavModel, findActiveItem } from "./navModel";
import useNavPrefs from "./useNavPrefs";
import useNavCounts from "./useNavCounts";
import CommandPalette from "./CommandPalette";

const NavContext = createContext(null);
/** Stable setter only — pages consume this so registering a header never re-renders them. */
const PageHeaderContext = createContext(null);

const isTypingTarget = (el) =>
  !!el && (/^(input|textarea|select)$/i.test(el.tagName) || el.isContentEditable);
const dialogOpen = () =>
  !!document.querySelector('[role="dialog"][data-state="open"],[role="alertdialog"][data-state="open"]');

export function NavProvider({ children, onNavigate }) {
  const { user } = useAuth();
  const { selectedBranchId } = useBranch();
  const userId = user?.id ?? null;
  const router = useRouter();
  const pathname = usePathname();
  const [supportEnabled, setSupportEnabled] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [pageHeader, setPageHeader] = useState(null); // { title, crumb, subtitle, backHref, backLabel } from the open page

  useEffect(() => {
    if (userId == null) {
      setSupportEnabled(false);
      return;
    }
    getSupportStatus()
      .then((st) => setSupportEnabled(Boolean(st?.enabled)))
      .catch(() => setSupportEnabled(false));
  }, [userId]);

  const { domains, items, panelItems } = useMemo(
    () =>
      buildNavModel(user?.modules || [], {
        extraItems: [
          // Global Search is open to every user (route whitelisted), as in the previous sidebar.
          { domainKey: "nav_home", groupKey: "nav_home_find", groupName: "Find Anything", key: "__global_search", name: "Global Search", route: "/search" },
          ...(supportEnabled
            ? [{ domainKey: "nav_service", groupKey: "nav_service_helpdesk", groupName: "Platform Helpdesk", key: "__support_tickets", name: "Support Tickets", route: "/support-tickets" }]
            : []),
        ],
      }),
    [user?.modules, supportEnabled]
  );

  const prefs = useNavPrefs(user?.id);
  const counts = useNavCounts({ userId, modules: user?.modules, branchId: selectedBranchId });
  const [selectedKey, setSelectedKey] = useState(null);
  const selectedRef = useRef(selectedKey);
  selectedRef.current = selectedKey;

  // On navigation: open the area that lists this page (stay in the open area if it lists it too).
  const { pushRecent } = prefs;
  useEffect(() => {
    const it = findActiveItem(pathname, panelItems, selectedRef.current);
    if (it) {
      setSelectedKey(it.domainKey);
      pushRecent(it.canonicalKey);
    }
  }, [pathname, panelItems, pushRecent]);

  const activeItem = useMemo(() => findActiveItem(pathname, panelItems, selectedKey), [pathname, panelItems, selectedKey]);
  const selectedDomain =
    domains.find((d) => d.key === selectedKey) || domains.find((d) => d.key === activeItem?.domainKey) || domains[0] || null;

  const countFor = useCallback((item) => counts[normalizePath(item?.route)] || 0, [counts]);
  const domainHasCounts = useCallback(
    (d) => d.groups.some((g) => g.items.some((i) => countFor(i) > 0)),
    [countFor]
  );

  const goTo = useCallback(
    (item) => {
      setPaletteOpen(false);
      onNavigate?.();
      if (item?.domainKey) setSelectedKey(item.domainKey);
      router.push(item.route);
    },
    [router, onNavigate]
  );

  // Ctrl/⌘+K anywhere, "/" when not typing.
  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      } else if (e.key === "/" && !e.metaKey && !e.ctrlKey && !e.altKey && !isTypingTarget(e.target) && !dialogOpen()) {
        e.preventDefault();
        setPaletteOpen(true);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const value = {
    user,
    domains,
    items,
    panelItems,
    selectedDomain,
    setSelectedKey,
    activeItem,
    counts,
    countFor,
    domainHasCounts,
    supportEnabled,
    paletteOpen,
    setPaletteOpen,
    pageHeader,
    goTo,
    ...prefs,
  };

  return (
    <NavContext.Provider value={value}>
      <PageHeaderContext.Provider value={setPageHeader}>{children}</PageHeaderContext.Provider>
      <CommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        items={items}
        recents={prefs.recents}
        pins={prefs.pins}
        countFor={countFor}
        onSelect={goTo}
        onGlobalSearch={() => {
          setPaletteOpen(false);
          onNavigate?.();
          router.push("/search");
        }}
      />
    </NavContext.Provider>
  );
}

export function useNav() {
  const ctx = useContext(NavContext);
  if (!ctx) throw new Error("useNav must be used inside <NavProvider>");
  return ctx;
}

/**
 * Pages call this instead of rendering their own title. The top bar shows:
 * - `title`    — only when the page is not a menu screen (the menu name is used otherwise)
 * - `crumb`    — extra breadcrumb for record / form context, e.g. "Edit Order - 1234"
 * - `subtitle` — muted description next to the breadcrumb
 * - `backHref` — back arrow (e.g. to the list)
 * Safe outside the dashboard shell (no-op).
 */
export function usePageHeader({ title, crumb, subtitle, backHref, backLabel } = {}) {
  const set = useContext(PageHeaderContext);
  useEffect(() => {
    if (set) set({ title, crumb, subtitle, backHref, backLabel });
  }, [set, title, crumb, subtitle, backHref, backLabel]);
  useEffect(() => () => set?.(null), [set]);
}

/** Current page title for small screens (mobile bar). */
export function MobilePageTitle({ className }) {
  const ctx = useContext(NavContext);
  const h = ctx?.pageHeader;
  const text = h?.crumb || ctx?.activeItem?.name || h?.title || "";
  return text ? <span className={className}>{text}</span> : null;
}

