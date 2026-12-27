"use client";

import ProtectedRoute from "@/components/common/ProtectedRoute";
import userService from "@/services/userMasterService";
import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { Box, Typography } from "@mui/material";

import { usePageHeader } from "@/components/layout/nav/NavContext";
export default function UserViewById() {
  // Title lives in the global top bar (breadcrumb).
  usePageHeader({ title: "User", backHref: "/user-master", backLabel: "Users" });
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const params = useParams();
  const id = params?.id;
  const router = useRouter();

  useEffect(() => {
    if (!id) return;
    userService
      .getUserMaster(id)
      .then((res) => {
        const payload = res?.data || res?.result || res;
        setData(payload);
      })
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <p>Loading...</p>;

  return (
    <ProtectedRoute>
      <Box>
        {data ? (
          <Box sx={{ mt: 2 }}>
            <div>
              <strong>Name:</strong> {data.name}
            </div>
            <div>
              <strong>Email:</strong> {data.email}
            </div>
            <div>
              <strong>Role:</strong> {data.role?.name}
            </div>
            <div>
              <strong>First Time Logged In:</strong>{" "}
              {data.first_login ? "Yes" : "No"}
            </div>
            <div>
              <strong>Status:</strong> {data.status}
            </div>
            <div>
              <strong>Mobile:</strong> {data.mobile_number || "-"}
            </div>
            <div>
              <strong>Blood Group:</strong> {data.blood_group || "-"}
            </div>
            <div>
              <strong>Birth Date:</strong>{" "}
              {data.brith_date
                ? new Date(data.brith_date).toLocaleDateString()
                : "-"}
            </div>
            <div>
              <strong>Address:</strong> {data.address || "-"}
            </div>
          </Box>
        ) : (
          <div>User not found</div>
        )}
      </Box>
    </ProtectedRoute>
  );
}
