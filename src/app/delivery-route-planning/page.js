"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import ProtectedRoute from "@/components/common/ProtectedRoute";
import { usePageHeader } from "@/components/layout/nav/NavContext";
import useModulePermission from "@/hooks/useModulePermission";
import RoutePlanner from "./components/RoutePlanner";
import PlansList from "./components/PlansList";
import VehiclesPanel from "./components/VehiclesPanel";

const TABS = ["plan", "plans", "vehicles"];

function RoutePlanningInner() {
    usePageHeader({ title: "Route Planning", subtitle: "Plan the delivery route first; challans are made from the plan" });
    const perm = useModulePermission("delivery_route_planning");
    const router = useRouter();
    const params = useSearchParams();
    const editPlanId = params.get("plan");
    const [tab, setTab] = useState(() => (TABS.includes(params.get("tab")) ? params.get("tab") : "plan"));

    useEffect(() => {
        if (editPlanId) setTab("plan");
    }, [editPlanId]);

    const changeTab = (t) => {
        setTab(t);
        const q = new URLSearchParams();
        if (t !== "plan") q.set("tab", t);
        router.replace(`/delivery-route-planning${q.toString() ? `?${q}` : ""}`, { scroll: false });
    };

    return (
        <div className="flex flex-col gap-3 p-1">
            <Tabs value={tab} onValueChange={changeTab} className="shrink-0">
                <TabsList>
                    <TabsTrigger value="plan">{editPlanId ? "Edit plan" : "Plan route"}</TabsTrigger>
                    <TabsTrigger value="plans">Plans</TabsTrigger>
                    <TabsTrigger value="vehicles">Vehicles</TabsTrigger>
                </TabsList>
            </Tabs>
            {tab === "plan" && <RoutePlanner key={editPlanId || "new"} editPlanId={editPlanId} perm={perm} />}
            {tab === "plans" && <PlansList />}
            {tab === "vehicles" && <VehiclesPanel perm={perm} />}
        </div>
    );
}

export default function RoutePlanningPage() {
    return (
        <ProtectedRoute>
            <Suspense fallback={null}>
                <RoutePlanningInner />
            </Suspense>
        </ProtectedRoute>
    );
}
