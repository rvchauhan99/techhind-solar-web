"use client";

/**
 * Branch dropdown in the top bar (desktop + mobile). "All branches" or one branch;
 * listings and dropdowns across the app follow the choice (see BranchContext).
 */
import { useState } from "react";
import { usePathname } from "next/navigation";
import { IconBuildingStore, IconCheck, IconChevronDown } from "@tabler/icons-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import { useBranch } from "@/context/BranchContext";
import { cn } from "@/lib/utils";

const ALL = "all";
// Screens where switching would throw away typed data → confirm first.
const FORM_ROUTE = /\/(new|add|create|edit)(\/|$)/i;

export default function BranchSwitcher({ className, compact = false }) {
  const pathname = usePathname();
  const { options, selectedBranch, selectedBranchId, setSelectedBranchId, locked } = useBranch();
  const [pending, setPending] = useState(null);

  if (!options.length) return null;

  const label = selectedBranch?.name || "All branches";

  const choose = (value) => {
    const next = value === ALL ? null : value;
    if (next === selectedBranchId) return;
    if (FORM_ROUTE.test(pathname || "")) {
      setPending(value);
      return;
    }
    setSelectedBranchId(next);
  };

  const trigger = (
    <>
      <IconBuildingStore className="h-4 w-4 shrink-0" />
      <span className={cn("truncate", compact ? "max-w-[96px]" : "max-w-[160px]")}>{label}</span>
      {!locked && <IconChevronDown className="h-3.5 w-3.5 shrink-0 opacity-60" />}
    </>
  );

  const triggerClass = cn(
    "border-border text-foreground flex h-[34px] shrink-0 items-center gap-1.5 rounded-[9px] border px-2.5 text-[13px] font-semibold",
    !locked && "hover:bg-muted cursor-pointer",
    className
  );

  if (locked) {
    return (
      <div className={triggerClass} title={`Branch: ${label}`} data-testid="branch-switcher">
        {trigger}
      </div>
    );
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          className={triggerClass}
          aria-label={`Branch: ${label}. Change branch`}
          title="Branch shown in lists and dropdowns"
          data-testid="branch-switcher"
        >
          {trigger}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuGroup>
            <DropdownMenuLabel>Show data for</DropdownMenuLabel>
            <DropdownMenuItem
              onClick={() => choose(ALL)}
              className="flex cursor-pointer items-center gap-2"
              data-testid="branch-option-all"
            >
              <span className="flex-1">All branches</span>
              {selectedBranchId == null && <IconCheck className="h-4 w-4" />}
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            {options.map((b) => (
              <DropdownMenuItem
                key={b.id}
                onClick={() => choose(b.id)}
                className="flex cursor-pointer items-center gap-2"
                data-testid={`branch-option-${b.id}`}
              >
                <span className="min-w-0 flex-1 truncate">{b.name}</span>
                {selectedBranchId === b.id && <IconCheck className="h-4 w-4" />}
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>

      <AlertDialog open={pending != null} onOpenChange={(open) => !open && setPending(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Change branch?</AlertDialogTitle>
            <AlertDialogDescription>
              This screen will reload for the new branch. Anything you have not saved will be lost.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Stay</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const v = pending;
                setPending(null);
                setSelectedBranchId(v === ALL ? null : v);
              }}
            >
              Change branch
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
