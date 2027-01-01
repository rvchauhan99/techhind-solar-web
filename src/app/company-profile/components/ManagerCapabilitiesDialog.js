"use client";

import { useEffect, useState } from "react";
import Loader from "@/components/common/Loader";
import Checkbox from "@/components/common/Checkbox";
import SearchInput from "@/components/common/SearchInput";
import PaginationControls from "@/components/common/PaginationControls";
import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogFooter,
} from "@/components/ui/dialog";
import userMasterService from "@/services/userMasterService";
import { DIALOG_FORM_MEDIUM } from "@/utils/formConstants";
import { WAREHOUSE_MANAGER_CAPABILITIES } from "@/utils/warehouseManagerCapabilities";

const SEARCH_DEBOUNCE_MS = 350;
const DEFAULT_PAGE_SIZE = 20;

function UserLabel({ user }) {
    return (
        <>
            {user.name}
            {user.email ? <span className="text-muted-foreground font-normal"> ({user.email})</span> : null}
        </>
    );
}

/**
 * Managers picker with per-capability checkboxes (warehouse managers, branch installation managers).
 * Without `defaultCapabilities` it is a plain user picker (HR managers).
 * Selected users stay pinned on top with their capabilities; other users come from a server-side
 * paginated search so the full user list is never loaded.
 */
export default function ManagerCapabilitiesDialog({
    open,
    onClose,
    title,
    loading = false,
    saving = false,
    selectedUsers = [],
    capabilities = {},
    defaultCapabilities,
    onToggleUser,
    onToggleCapability,
    onSave,
    helperText,
    namePrefix = "manager",
}) {
    const [query, setQuery] = useState("");
    const [debouncedQuery, setDebouncedQuery] = useState("");
    const [page, setPage] = useState(1);
    const [limit, setLimit] = useState(DEFAULT_PAGE_SIZE);
    const [results, setResults] = useState([]);
    const [total, setTotal] = useState(0);
    const [searching, setSearching] = useState(false);
    const [searchError, setSearchError] = useState("");

    useEffect(() => {
        if (!open) return;
        setQuery("");
        setDebouncedQuery("");
        setPage(1);
    }, [open]);

    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedQuery(query.trim());
            setPage(1);
        }, SEARCH_DEBOUNCE_MS);
        return () => clearTimeout(timer);
    }, [query]);

    useEffect(() => {
        if (!open) return undefined;
        let cancelled = false;
        setSearching(true);
        setSearchError("");
        userMasterService
            .listUserMasters({ page, limit, q: debouncedQuery || undefined, status: "active" })
            .then((res) => {
                if (cancelled) return;
                const payload = res?.result ?? res?.data ?? res;
                const rows = Array.isArray(payload) ? payload : payload?.data ?? [];
                setResults(Array.isArray(rows) ? rows : []);
                setTotal(Number(payload?.meta?.total ?? rows.length) || 0);
            })
            .catch((err) => {
                if (cancelled) return;
                setResults([]);
                setTotal(0);
                setSearchError(err?.response?.data?.message || "Failed to search users");
            })
            .finally(() => {
                if (!cancelled) setSearching(false);
            });
        return () => {
            cancelled = true;
        };
    }, [open, debouncedQuery, page, limit]);

    const selectedIdSet = new Set(selectedUsers.map((u) => Number(u.id)));
    const unselectedResults = results.filter((u) => !selectedIdSet.has(Number(u.id)));

    return (
        <Dialog
            open={open}
            onOpenChange={(isOpen) => {
                if (!isOpen) onClose();
            }}
        >
            <DialogContent className={DIALOG_FORM_MEDIUM} showCloseButton={true}>
                <DialogHeader>
                    <DialogTitle>{title}</DialogTitle>
                </DialogHeader>
                <div className="pt-2">
                    {loading ? (
                        <div className="flex justify-center py-6">
                            <Loader />
                        </div>
                    ) : (
                        <div className="space-y-2">
                            <SearchInput
                                fullWidth
                                size="small"
                                placeholder="Search users by name or email"
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                aria-label="Search users"
                            />
                            <div className="max-h-[55vh] overflow-y-auto rounded-md border border-input p-2 space-y-2">
                                <div className="space-y-1.5">
                                    <p className="text-xs font-medium text-muted-foreground">
                                        Selected managers ({selectedUsers.length})
                                    </p>
                                    {selectedUsers.length === 0 ? (
                                        <p className="text-sm text-muted-foreground">
                                            No managers selected. Search below and tick a user to add.
                                        </p>
                                    ) : (
                                        selectedUsers.map((user) => {
                                            const userCapabilities =
                                                capabilities[Number(user.id)] || defaultCapabilities?.();
                                            return (
                                                <div key={`selected-${user.id}`} className="space-y-1">
                                                    <Checkbox
                                                        name={`${namePrefix}-${user.id}`}
                                                        label={<UserLabel user={user} />}
                                                        checked
                                                        onChange={(e) => onToggleUser(user, !!e.target.checked)}
                                                    />
                                                    {userCapabilities ? (
                                                        <div className="ml-6 grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1 rounded-md bg-muted/40 px-2 py-1.5">
                                                            {WAREHOUSE_MANAGER_CAPABILITIES.map(({ key, label }) => (
                                                                <Checkbox
                                                                    key={key}
                                                                    name={`${namePrefix}-${user.id}-${key}`}
                                                                    label={label}
                                                                    checked={userCapabilities[key] === true}
                                                                    onChange={(e) =>
                                                                        onToggleCapability(user.id, key, !!e.target.checked)
                                                                    }
                                                                />
                                                            ))}
                                                        </div>
                                                    ) : null}
                                                </div>
                                            );
                                        })
                                    )}
                                </div>
                                <div className="space-y-1.5 border-t border-border pt-2">
                                    <p className="text-xs font-medium text-muted-foreground">
                                        {debouncedQuery ? `Users matching “${debouncedQuery}”` : "All users"}
                                    </p>
                                    {searching ? (
                                        <div className="flex justify-center py-3">
                                            <Loader />
                                        </div>
                                    ) : searchError ? (
                                        <p className="text-sm text-destructive">{searchError}</p>
                                    ) : unselectedResults.length === 0 ? (
                                        <p className="text-sm text-muted-foreground py-1">
                                            {results.length > 0 ? "All users on this page are already selected." : "No users found."}
                                        </p>
                                    ) : (
                                        unselectedResults.map((user) => (
                                            <Checkbox
                                                key={`result-${user.id}`}
                                                name={`${namePrefix}-${user.id}`}
                                                label={<UserLabel user={user} />}
                                                checked={false}
                                                onChange={(e) => onToggleUser(user, !!e.target.checked)}
                                            />
                                        ))
                                    )}
                                </div>
                            </div>
                            <PaginationControls
                                page={page - 1}
                                rowsPerPage={limit}
                                totalCount={total}
                                onPageChange={(zeroBased) => setPage(zeroBased + 1)}
                                onRowsPerPageChange={(next) => {
                                    setLimit(next);
                                    setPage(1);
                                }}
                                rowsPerPageOptions={[20, 50]}
                            />
                            {helperText ? <p className="text-xs text-muted-foreground">{helperText}</p> : null}
                        </div>
                    )}
                </div>
                <DialogFooter className="mt-4">
                    <Button type="button" variant="outline" size="sm" onClick={onClose}>
                        Cancel
                    </Button>
                    <Button type="button" size="sm" loading={saving} disabled={loading} onClick={onSave}>
                        Save
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
