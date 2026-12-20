"use client";

import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import adminAxios from "@/lib/api/adminAxios";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import StatusBadge from "../components/StatusBadge";
import ModeBadge from "../components/ModeBadge";
import { toastSuccess, toastError } from "@/utils/toast";

export default function AdminTenantDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const id = params?.id;
  const [tenant, setTenant] = useState(null);
  const [usage, setUsage] = useState(null);
  const [usageMonth, setUsageMonth] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await adminAxios.get(`/admin/tenants/${id}`);
        if (!cancelled) setTenant(res?.data?.result ?? res?.data);
      } catch (err) {
        if (!cancelled) {
          const msg = err.response?.data?.message || err.message || "Failed to load tenant";
          setError(msg);
          toastError(msg);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [id]);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await adminAxios.get(`/admin/tenants/${id}/usage?month=${usageMonth}`);
        if (!cancelled) setUsage(res?.data?.result ?? res?.data);
      } catch {
        if (!cancelled) setUsage(null);
      }
    })();
    return () => { cancelled = true; };
  }, [id, usageMonth]);

  const [webHostDraft, setWebHostDraft] = useState("");
  useEffect(() => {
    setWebHostDraft(tenant?.web_host || "");
  }, [tenant?.web_host]);

  const handleSaveWebHost = async () => {
    if (!tenant) return;
    setActionLoading(true);
    try {
      const res = await adminAxios.patch(`/admin/tenants/${id}`, {
        web_host: webHostDraft.trim() || null,
      });
      const updated = res?.data?.result ?? res?.data;
      const savedHost = updated && "web_host" in updated ? updated.web_host : webHostDraft.trim() || null;
      toastSuccess("Web host updated");
      setTenant((prev) => (prev ? { ...prev, web_host: savedHost } : null));
    } catch (err) {
      const msg = err.response?.data?.message || err.message || "Update failed";
      setError(msg);
      toastError(msg);
    } finally {
      setActionLoading(false);
    }
  };

  const emptyBucketForm = {
    bucket_provider: "",
    bucket_name: "",
    bucket_region: "",
    bucket_endpoint: "",
    bucket_access_key: "",
    bucket_secret_key: "",
  };
  const [bucketForm, setBucketForm] = useState(emptyBucketForm);
  useEffect(() => {
    if (!tenant) return;
    setBucketForm({
      bucket_provider: tenant.bucket_provider || "",
      bucket_name: tenant.bucket_name || "",
      bucket_region: tenant.bucket_region || "",
      bucket_endpoint: tenant.bucket_endpoint || "",
      bucket_access_key: "",
      bucket_secret_key: "",
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenant?.id, tenant?.bucket_name, tenant?.bucket_provider, tenant?.bucket_region, tenant?.bucket_endpoint]);
  const updateBucket = (key, value) => setBucketForm((prev) => ({ ...prev, [key]: value }));

  const handleSaveBucket = async () => {
    if (!tenant) return;
    setActionLoading(true);
    try {
      const payload = {
        bucket_provider: bucketForm.bucket_provider.trim(),
        bucket_name: bucketForm.bucket_name.trim(),
        bucket_region: bucketForm.bucket_region.trim(),
        bucket_endpoint: bucketForm.bucket_endpoint.trim(),
      };
      if (bucketForm.bucket_access_key.trim()) payload.bucket_access_key = bucketForm.bucket_access_key.trim();
      if (bucketForm.bucket_secret_key.trim()) payload.bucket_secret_key = bucketForm.bucket_secret_key.trim();
      const res = await adminAxios.patch(`/admin/tenants/${id}`, payload);
      const updated = res?.data?.result ?? res?.data;
      toastSuccess("Bucket settings saved");
      if (updated && updated.id) setTenant(updated);
      setBucketForm((prev) => ({ ...prev, bucket_access_key: "", bucket_secret_key: "" }));
    } catch (err) {
      const msg = err.response?.data?.message || err.message || "Update failed";
      setError(msg);
      toastError(msg);
    } finally {
      setActionLoading(false);
    }
  };

  const handleStatusToggle = async () => {
    if (!tenant) return;
    const newStatus = tenant.status === "active" ? "suspended" : "active";
    setActionLoading(true);
    try {
      await adminAxios.patch(`/admin/tenants/${id}`, { status: newStatus });
      toastSuccess("Tenant status updated");
      setTenant((prev) => (prev ? { ...prev, status: newStatus } : null));
    } catch (err) {
      const msg = err.response?.data?.message || err.message || "Update failed";
      setError(msg);
      toastError(msg);
    } finally {
      setActionLoading(false);
    }
  };

  const formatDate = (d) => {
    if (!d) return "—";
    try {
      return new Date(d).toLocaleDateString();
    } catch {
      return "—";
    }
  };

  if (loading && !tenant) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/admin/tenants">← Tenants</Link>
        </Button>
        <div className="py-12 text-center text-muted-foreground">Loading…</div>
      </div>
    );
  }

  if (error && !tenant) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/admin/tenants">← Tenants</Link>
        </Button>
        <div className="rounded-md border border-destructive/50 bg-destructive/10 px-4 py-2 text-sm text-destructive">
          {error}
        </div>
      </div>
    );
  }

  if (!tenant) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/admin/tenants">← Tenants</Link>
        </Button>
        <p className="text-muted-foreground">Tenant not found.</p>
      </div>
    );
  }

  const br = tenant.billing_readiness ?? {};
  const sharedBilling = br.shared_billing ?? tenant.mode === "shared";
  const dedicatedBilling = br.dedicated_billing ?? tenant.mode === "dedicated";

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="sm" asChild>
            <Link href="/admin/tenants">← Tenants</Link>
          </Button>
          <h1 className="text-2xl font-semibold">{tenant.tenant_key}</h1>
          <ModeBadge mode={tenant.mode} />
          <StatusBadge status={tenant.status} />
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link href={`/admin/tenants/${id}/edit`}>Edit</Link>
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={actionLoading}
            onClick={handleStatusToggle}
          >
            {tenant.status === "active" ? "Suspend" : "Activate"}
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-md border border-destructive/50 bg-destructive/10 px-4 py-2 text-sm text-destructive">
          {error}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Basic info</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p><span className="text-muted-foreground">Tenant key:</span> {tenant.tenant_key}</p>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-muted-foreground">Web host:</span>
            <Input
              className="h-8 w-64"
              value={webHostDraft}
              onChange={(e) => setWebHostDraft(e.target.value)}
              placeholder="e.g. crm.customer.com (optional)"
            />
            <Button
              size="sm"
              variant="outline"
              onClick={handleSaveWebHost}
              disabled={actionLoading || (webHostDraft.trim() || "") === (tenant.web_host || "")}
            >
              Save
            </Button>
          </div>
          <p><span className="text-muted-foreground">Mode:</span> {tenant.mode}</p>
          <p><span className="text-muted-foreground">Status:</span> {tenant.status}</p>
          <p><span className="text-muted-foreground">Created:</span> {formatDate(tenant.created_at)}</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Storage bucket</CardTitle>
          <CardDescription>
            Files (uploads, PDFs) for this tenant. Keys are stored encrypted and never shown; leave a key
            empty to keep the saved one.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <span className="text-muted-foreground">Provider</span>
              <Select value={bucketForm.bucket_provider || undefined} onValueChange={(v) => updateBucket("bucket_provider", v)}>
                <SelectTrigger>
                  <SelectValue placeholder="Select provider" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="r2">Cloudflare R2</SelectItem>
                  <SelectItem value="spaces">DigitalOcean Spaces</SelectItem>
                  <SelectItem value="s3">Amazon S3</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <span className="text-muted-foreground">Bucket name</span>
              <Input value={bucketForm.bucket_name} onChange={(e) => updateBucket("bucket_name", e.target.value)} placeholder="e.g. solar-customer" />
            </div>
            <div className="space-y-1">
              <span className="text-muted-foreground">Region</span>
              <Input value={bucketForm.bucket_region} onChange={(e) => updateBucket("bucket_region", e.target.value)} placeholder="auto" />
            </div>
            <div className="space-y-1">
              <span className="text-muted-foreground">Endpoint</span>
              <Input value={bucketForm.bucket_endpoint} onChange={(e) => updateBucket("bucket_endpoint", e.target.value)} placeholder="https://<account>.r2.cloudflarestorage.com" />
            </div>
            <div className="space-y-1">
              <span className="text-muted-foreground">
                Access key {tenant.bucket_access_key_set ? "(saved — leave empty to keep)" : "(not set)"}
              </span>
              <Input type="password" autoComplete="new-password" value={bucketForm.bucket_access_key} onChange={(e) => updateBucket("bucket_access_key", e.target.value)} />
            </div>
            <div className="space-y-1">
              <span className="text-muted-foreground">
                Secret key {tenant.bucket_secret_key_set ? "(saved — leave empty to keep)" : "(not set)"}
              </span>
              <Input type="password" autoComplete="new-password" value={bucketForm.bucket_secret_key} onChange={(e) => updateBucket("bucket_secret_key", e.target.value)} />
            </div>
          </div>
          <Button size="sm" onClick={handleSaveBucket} disabled={actionLoading}>
            Save bucket settings
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Infrastructure (read-only)</CardTitle>
          <CardDescription>Database and bucket names only; no credentials.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p><span className="text-muted-foreground">Database:</span> {tenant.db_name ?? "—"}</p>
          <p><span className="text-muted-foreground">Bucket:</span> {tenant.bucket_name ?? "—"}</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Usage summary</CardTitle>
          <CardDescription>Monthly usage from customer_usage_daily.</CardDescription>
          <div className="pt-2">
            <Select value={usageMonth} onValueChange={setUsageMonth}>
              <SelectTrigger className="w-[140px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Array.from({ length: 12 }, (_, i) => {
                  const d = new Date();
                  d.setMonth(d.getMonth() - i);
                  const v = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
                  return <SelectItem key={v} value={v}>{v}</SelectItem>;
                })}
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {usage ? (
            <>
              <p><span className="text-muted-foreground">API requests:</span> {usage.api_requests ?? 0}</p>
              <p><span className="text-muted-foreground">PDFs generated:</span> {usage.pdf_generated ?? 0}</p>
              <p><span className="text-muted-foreground">Active users:</span> {usage.active_users ?? 0}</p>
              <p><span className="text-muted-foreground">Storage (GB):</span> {usage.storage_gb ?? 0}</p>
              {usage.usage_score != null && (
                <p><span className="text-muted-foreground">Usage score:</span> {usage.usage_score}</p>
              )}
            </>
          ) : (
            <p className="text-muted-foreground">No usage data for this month.</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Billing readiness</CardTitle>
          <CardDescription>Derived from tenant mode.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p><span className="text-muted-foreground">Included in shared billing:</span> {sharedBilling ? "Yes" : "No"}</p>
          <p><span className="text-muted-foreground">Dedicated billing:</span> {dedicatedBilling ? "Yes" : "No"}</p>
        </CardContent>
      </Card>
    </div>
  );
}
