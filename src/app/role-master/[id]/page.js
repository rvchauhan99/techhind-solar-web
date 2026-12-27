"use client";

import { useEffect, useState } from "react";
import ProtectedRoute from "@/components/common/ProtectedRoute";
import roleService from "@/services/roleMasterService";
import { useParams } from "next/navigation";
import { Box, Typography } from "@mui/material";
import { usePageHeader } from "@/components/layout/nav/NavContext";

export default function RoleViewById() {
  const params = useParams();
  const id = params?.id;
  const [role, setRole] = useState(null);
  usePageHeader({ crumb: role?.name || undefined, backHref: "/role-master", backLabel: "Roles" });

  useEffect(() => {
    if (!id) return;
    (async () => {
      try {
        const res = await roleService.getRoleMaster(id);
        setRole(res.result || res.data || res);
      } catch (err) {
        // Error handled silently
      }
    })();
  }, [id]);

  return (
    <ProtectedRoute>
      <Box>
        {role ? (
          <div>
            <Typography>
              <strong>Description:</strong> {role.description}
            </Typography>
            <Typography>
              <strong>Status:</strong> {role.status}
            </Typography>
          </div>
        ) : (
          <div>Loading...</div>
        )}
      </Box>
    </ProtectedRoute>
  );
}
