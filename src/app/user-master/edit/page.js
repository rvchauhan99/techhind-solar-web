"use client";

import ProtectedRoute from "@/components/common/ProtectedRoute";
import AddEditPageShell from "@/components/common/AddEditPageShell";
import Loader from "@/components/common/Loader";
import UserForm from "../components/UserForm";
import userService from "@/services/userMasterService";
import roleService from "@/services/roleMasterService";
import { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useListReturnNavigation } from "@/hooks/useListReturnNavigation";

function LoadingState() {
  return (
    <AddEditPageShell title="Edit User" listHref="/user-master" listLabel="User Master">
      <div className="flex justify-center items-center min-h-[50vh]">
        <Loader />
      </div>
    </AddEditPageShell>
  );
}

function EditUserContent() {
  const [roles, setRoles] = useState([]);
  const [managers, setManagers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [serverError, setServerError] = useState(null);
  const [defaultValues, setDefaultValues] = useState(null);
  const router = useRouter();
  const { goToList } = useListReturnNavigation("/user-master");
  const searchParams = useSearchParams();
  const id = searchParams.get("id");

  useEffect(() => {
    roleService
      .listRoleMasters({ page: 1, limit: 500 })
      .then((res) => {
        const rows = res?.result?.data || res?.data || res?.rows || [];
        setRoles(Array.isArray(rows) ? rows : []);
      })
      .catch(() => setRoles([]));

    userService
      .listUserMasters({ status: "active", limit: 1000, page: 1, sortBy: "name", sortOrder: "ASC" })
      .then((res) => {
        const result = res?.result || res;
        const data = result?.data || [];
        const currentId = Number(id);
        const filtered = Array.isArray(data)
          ? data.filter((user) => Number(user.id) !== currentId)
          : [];
        setManagers(filtered);
      })
      .catch(() => setManagers([]));
  }, [id]);

  useEffect(() => {
    if (!id) return;
    userService
      .getUserMaster(id)
      .then((res) => {
        const payload = res?.result || res?.data || res;
        setDefaultValues(payload && typeof payload === "object" ? payload : null);
      })
      .catch((err) =>
        setServerError(err.response?.data?.message || err.message)
      )
      .finally(() => setLoading(false));
  }, [id]);

  const handleSubmit = async (payload) => {
    setLoading(true);
    try {
      await userService.updateUserMaster(id, payload);
      goToList();
    } catch (err) {
      setServerError(err.response?.data?.message || err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <ProtectedRoute>
      <AddEditPageShell title="Edit User" listHref="/user-master" listLabel="User Master">
        <UserForm
          defaultValues={defaultValues}
          onSubmit={handleSubmit}
          loading={loading}
          roles={roles}
          managers={managers}
          serverError={serverError}
          onClearServerError={() => setServerError(null)}
        />
      </AddEditPageShell>
    </ProtectedRoute>
  );
}

export default function EditUserPage() {
  return (
    <ProtectedRoute>
      <Suspense fallback={<LoadingState />}>
        <EditUserContent />
      </Suspense>
    </ProtectedRoute>
  );
}
