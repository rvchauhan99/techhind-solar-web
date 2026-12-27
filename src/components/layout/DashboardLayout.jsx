"use client";

import { Fragment, useCallback, useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/hooks/useAuth";
import { getAccessToken } from "@/lib/authStorage";
import Sidebar from "@/components/layout/Sidebar";
import { NavProvider, MobilePageTitle } from "@/components/layout/nav/NavContext";
import TopBar from "@/components/layout/nav/TopBar";
import BranchSwitcher from "@/components/layout/nav/BranchSwitcher";
import { BranchProvider, useBranch } from "@/context/BranchContext";
import { Button } from "@/components/ui/button";
import {
  IconMenu2,
  IconX,
  IconArrowsMinimize,
  IconMaximize,
  IconMinimize,
} from "@tabler/icons-react";

const SIDEBAR_STORAGE_KEY = "solar-sidebar-collapsed";
const FOCUS_FULLSCREEN_KEY = "solar-focus-fullscreen";
const MOBILE_MQ = "(max-width: 1023px)";

function getStoredSidebarCollapsed() {
  if (typeof window === "undefined") return false;
  return localStorage.getItem(SIDEBAR_STORAGE_KEY) === "true";
}

function getStoredFocusFullscreen() {
  if (typeof window === "undefined") return false;
  return localStorage.getItem(FOCUS_FULLSCREEN_KEY) === "true";
}

function isDialogOpen() {
  if (typeof document === "undefined") return false;
  return !!document.querySelector(
    '[role="dialog"][data-state="open"],[role="alertdialog"][data-state="open"]'
  );
}

export default function DashboardLayout({ children }) {
  const { user } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() =>
    getStoredSidebarCollapsed()
  );
  const [sidebarHoverExpanded, setSidebarHoverExpanded] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [focusFullscreen, setFocusFullscreen] = useState(() =>
    getStoredFocusFullscreen()
  );
  const [docFullscreen, setDocFullscreen] = useState(false);
  const [nativeFsSupported, setNativeFsSupported] = useState(false);

  // Desktop layout bounds vs floating hover (desktop only)
  const isFloatingHover =
    !isMobile && sidebarCollapsed && sidebarHoverExpanded;
  const layoutSidebarExpanded = !sidebarCollapsed;

  // Dual-rail sidebar: rail (68px) + context panel (262px) = 330px. Collapsed = rail only.
  // Mobile drawer must never use the desktop icon-rail width (w-17)
  const sidebarShellWidthClass = isMobile
    ? "w-[330px] max-w-[90vw]"
    : layoutSidebarExpanded || isFloatingHover
      ? "w-[330px]"
      : "w-17";

  const persistFocusFullscreen = useCallback((next) => {
    setFocusFullscreen(next);
    if (typeof window !== "undefined") {
      localStorage.setItem(FOCUS_FULLSCREEN_KEY, String(next));
    }
  }, []);

  const handleToggleCollapse = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      if (typeof window !== "undefined") {
        localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      }
      return next;
    });
  };

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia(MOBILE_MQ);
    const sync = () => {
      const mobile = mq.matches;
      setIsMobile(mobile);
      if (mobile) setSidebarHoverExpanded(false);
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (focusFullscreen) setSidebarOpen(false);
  }, [focusFullscreen]);

  // Close mobile drawer on navigate
  useEffect(() => {
    setSidebarOpen(false);
  }, [pathname]);

  // Lock body scroll while mobile drawer is open
  useEffect(() => {
    if (typeof document === "undefined") return;
    if (!isMobile || !sidebarOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isMobile, sidebarOpen]);

  useEffect(() => {
    if (!focusFullscreen && typeof document !== "undefined" && document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
  }, [focusFullscreen]);

  useEffect(() => {
    const sync = () => setDocFullscreen(!!document.fullscreenElement);
    sync();
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);

  useEffect(() => {
    setNativeFsSupported(
      typeof document !== "undefined" && !!document.fullscreenEnabled
    );
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.ctrlKey && e.shiftKey && (e.key === "f" || e.key === "F")) {
        e.preventDefault();
        setFocusFullscreen((prev) => {
          const next = !prev;
          if (typeof window !== "undefined") {
            localStorage.setItem(FOCUS_FULLSCREEN_KEY, String(next));
          }
          return next;
        });
        return;
      }
      if (e.key === "Escape") {
        if (isDialogOpen()) return;
        if (sidebarOpen && isMobile) {
          e.preventDefault();
          setSidebarOpen(false);
          return;
        }
        if (focusFullscreen) {
          e.preventDefault();
          persistFocusFullscreen(false);
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [focusFullscreen, persistFocusFullscreen, sidebarOpen, isMobile]);

  useEffect(() => {
    const hasToken = typeof window !== "undefined" && !!getAccessToken();
    if (!user && !hasToken && !pathname?.startsWith("/auth") && pathname !== "/") {
      const returnUrl = pathname ? `?returnUrl=${encodeURIComponent(pathname)}` : "";
      router.push(`/auth/login${returnUrl}`);
      return;
    }
    setIsCheckingAuth(false);
  }, [user, pathname, router]);

  const toggleDocumentFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  }, []);

  if (isCheckingAuth) {
    return (
      <div className="bg-background flex h-dvh overflow-hidden">
        <div className="flex flex-1 items-center justify-center">
          <div className="text-muted-foreground">Loading...</div>
        </div>
      </div>
    );
  }

  return (
    <BranchProvider>
    <NavProvider onNavigate={() => setSidebarOpen(false)}>
    <div className="bg-background relative flex h-screen overflow-hidden">
      {focusFullscreen && (
        <div className="fixed top-2 right-2 z-[1600] flex gap-1">
          {nativeFsSupported && (
            <Button
              type="button"
              variant="secondary"
              size="icon"
              className="bg-background/95 shadow-md backdrop-blur-sm min-h-10 min-w-10"
              onClick={toggleDocumentFullscreen}
              aria-label={
                docFullscreen
                  ? "Exit browser full screen"
                  : "Browser full screen"
              }
              title={
                docFullscreen
                  ? "Exit browser full screen"
                  : "Browser full screen (hide browser UI)"
              }
            >
              {docFullscreen ? (
                <IconMinimize className="h-5 w-5" />
              ) : (
                <IconMaximize className="h-5 w-5" />
              )}
            </Button>
          )}
          <Button
            type="button"
            variant="secondary"
            size="icon"
            className="bg-background/95 shadow-md backdrop-blur-sm min-h-10 min-w-10"
            onClick={() => persistFocusFullscreen(false)}
            aria-label="Exit full screen"
            title="Exit full screen (Esc)"
          >
            <IconArrowsMinimize className="h-5 w-5" />
          </Button>
        </div>
      )}

      {/* Sidebar: off-canvas on mobile; persistent on lg+ */}
      {!focusFullscreen && (
        <div
          className={`fixed inset-y-0 left-0 z-[1100] transform transition-all duration-300 ease-in-out lg:translate-x-0 ${sidebarShellWidthClass} ${
            sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
          } ${isFloatingHover ? "shadow-xl border-r border-border" : ""} ${
            isMobile && sidebarOpen ? "shadow-xl" : ""
          }`}
          onMouseEnter={() => {
            if (!isMobile && sidebarCollapsed) setSidebarHoverExpanded(true);
          }}
          onMouseLeave={() => {
            if (!isMobile) setSidebarHoverExpanded(false);
          }}
        >
          <Sidebar
            setSidebarOpen={setSidebarOpen}
            collapsed={!isMobile && sidebarCollapsed && !sidebarHoverExpanded}
            onToggleCollapse={handleToggleCollapse}
            onEnterFocusFullscreen={() => persistFocusFullscreen(true)}
          />
        </div>
      )}

      {/* Mobile drawer backdrop */}
      {!focusFullscreen && sidebarOpen && (
        <div
          className="bg-background/80 fixed inset-0 z-[1050] backdrop-blur-sm lg:hidden"
          onClick={() => setSidebarOpen(false)}
          onKeyDown={(e) => e.key === "Escape" && setSidebarOpen(false)}
          role="button"
          tabIndex={0}
          aria-label="Close menu"
        />
      )}

      {/* Main Content: desktop padding only; mobile is full width */}
      <div
        className={`flex flex-1 flex-col overflow-hidden transition-[padding] duration-300 ease-in-out ${
          focusFullscreen
            ? "lg:pl-0"
            : layoutSidebarExpanded
              ? "lg:pl-[330px]"
              : "lg:pl-17"
        }`}
      >
        {/* Mobile top bar */}
        {!focusFullscreen && (
          <div className="border-border bg-background flex h-14 shrink-0 items-center gap-2 border-b px-4 lg:hidden">
            <Button
              variant="outline"
              size="icon"
              className="min-w-10!"
              onClick={() => setSidebarOpen(!sidebarOpen)}
              aria-label={sidebarOpen ? "Close menu" : "Open menu"}
              aria-expanded={sidebarOpen}
            >
              {sidebarOpen ? (
                <IconX className="h-5 w-5" />
              ) : (
                <IconMenu2 className="h-5 w-5" />
              )}
            </Button>
            <Link href="/home" className="flex items-center gap-0.5">
              <span className="text-lg font-semibold text-foreground">
                Solar
              </span>
            </Link>
            <MobilePageTitle className="text-muted-foreground min-w-0 truncate text-sm font-medium" />
            <div className="ml-auto" />
            <BranchSwitcher compact />
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="min-w-10!"
              onClick={() => persistFocusFullscreen(true)}
              aria-label="Full screen"
              title="Full screen"
            >
              <IconMaximize className="h-5 w-5" />
            </Button>
          </div>
        )}

        {!focusFullscreen && (
          <TopBar
            collapsed={sidebarCollapsed}
            onToggleCollapse={handleToggleCollapse}
            onEnterFocusFullscreen={() => persistFocusFullscreen(true)}
          />
        )}

        <main
          className={
            focusFullscreen
              ? "bg-content flex-1 overflow-y-auto py-1 px-2 lg:px-2"
              : "bg-content flex-1 overflow-y-auto py-2 lg:px-4"
          }
        >
          <BranchKeyed>{children}</BranchKeyed>
        </main>
      </div>
    </div>
    </NavProvider>
    </BranchProvider>
  );
}

/** Remounts the page when the top-bar branch changes so its lists and dropdowns reload. */
function BranchKeyed({ children }) {
  const { branchVersion } = useBranch();
  return <Fragment key={`branch-${branchVersion}`}>{children}</Fragment>;
}
