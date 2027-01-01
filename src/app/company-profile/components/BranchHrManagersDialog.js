"use client";

import { useEffect, useState } from "react";
import companyService from "@/services/companyService";
import { toastSuccess, toastError } from "@/utils/toast";
import ManagerCapabilitiesDialog from "./ManagerCapabilitiesDialog";

/** HR managers of one branch: the users who give the HR approval (L2) for its employees. */
export default function BranchHrManagersDialog({ branch, onClose, onSaved }) {
    const [selected, setSelected] = useState([]);
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const branchId = branch?.id ?? null;

    useEffect(() => {
        if (!branchId) return undefined;
        let cancelled = false;
        setSelected([]);
        setLoading(true);
        companyService
            .getBranchHrManagers(branchId)
            .then((res) => {
                if (!cancelled) setSelected(res?.result ?? res?.data ?? []);
            })
            .catch((err) => {
                if (cancelled) return;
                // Saving an empty list would unlink everyone, so do not stay open without the real one.
                toastError(err?.response?.data?.message || "Failed to load HR managers");
                onClose();
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => {
            cancelled = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [branchId]);

    const toggleUser = (user, checked) =>
        setSelected((prev) => {
            const others = prev.filter((u) => Number(u.id) !== Number(user.id));
            return checked ? [...others, { id: user.id, name: user.name, email: user.email }] : others;
        });

    const save = async () => {
        setSaving(true);
        try {
            await companyService.setBranchHrManagers(
                branchId,
                selected.map((u) => Number(u.id))
            );
            toastSuccess("HR managers updated");
            onClose();
            onSaved?.();
        } catch (err) {
            toastError(err?.response?.data?.message || "Failed to save HR managers");
        } finally {
            setSaving(false);
        }
    };

    return (
        <ManagerCapabilitiesDialog
            open={Boolean(branch)}
            onClose={onClose}
            title={`HR managers – ${branch?.name ?? ""}`}
            loading={loading}
            saving={saving}
            selectedUsers={selected}
            onToggleUser={toggleUser}
            onSave={save}
            namePrefix="hr-manager"
            helperText="Only these users can give the HR approval (L2) for employees of this branch. You can add more than one; approval from any one of them is enough."
        />
    );
}
