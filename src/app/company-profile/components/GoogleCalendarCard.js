"use client";

import { useEffect, useState } from "react";
import Input from "@/components/common/Input";
import FormGrid from "@/components/common/FormGrid";
import { Button } from "@/components/ui/button";
import companyService from "@/services/companyService";
import { toastSuccess, toastError } from "@/utils/toast";

/**
 * The company's own Google client and account. Only when both are there, video interviews get a
 * Google Meet link by themselves; otherwise the link is pasted in the interview as before.
 */
export default function GoogleCalendarCard() {
    const [saved, setSaved] = useState(null);
    const [form, setForm] = useState({ client_id: "", client_secret: "" });
    const [errors, setErrors] = useState({});
    const [busy, setBusy] = useState(false);

    const show = (settings) => {
        setSaved(settings);
        setForm({ client_id: settings.client_id, client_secret: "" });
        setErrors({});
    };

    const run = async (work, fallback) => {
        setBusy(true);
        try {
            await work();
        } catch (err) {
            toastError(err?.response?.data?.message || fallback);
        } finally {
            setBusy(false);
        }
    };

    useEffect(() => {
        // Back from Google: take the one-time code out of the address before using it.
        const query = new URLSearchParams(window.location.search);
        const code = query.get("google_code");
        const state = query.get("google_state");
        const refused = query.get("google_error");
        if (code || refused) window.history.replaceState(null, "", window.location.pathname);
        if (refused) toastError("Google was not connected");

        run(async () => {
            if (code) {
                try {
                    show((await companyService.connectGoogle({ code, state })).result);
                    toastSuccess("Google Calendar connected");
                    return;
                } catch (err) {
                    toastError(err?.response?.data?.message || "Could not connect Google");
                }
            }
            show((await companyService.getGoogleSettings()).result);
        }, "Could not load the Google connection");
    }, []);

    if (!saved) return null;

    const clientId = form.client_id.trim();
    // The saved secret belongs to the saved Client ID.
    const keepsSecret = saved.has_secret && saved.client_id === clientId;
    const changed = clientId !== saved.client_id || Boolean(form.client_secret.trim());

    const change = (e) => {
        const { name, value } = e.target;
        setForm((prev) => ({ ...prev, [name]: value }));
        setErrors((prev) => ({ ...prev, [name]: undefined }));
    };

    const save = () => {
        const next = {};
        if (!clientId) next.client_id = "Client ID is required";
        if (!form.client_secret.trim() && !keepsSecret) next.client_secret = "Client secret is required";
        setErrors(next);
        if (Object.keys(next).length) return;
        run(async () => {
            show((await companyService.saveGoogleSettings(form)).result);
            toastSuccess("Google settings saved");
        }, "Could not save the Google settings");
    };
    const remove = () => {
        if (!window.confirm("Remove the Google setup? New video interviews will then need a pasted meeting link.")) return;
        run(async () => {
            show((await companyService.saveGoogleSettings({ client_id: "" })).result);
            toastSuccess("Google setup removed");
        }, "Could not remove the Google setup");
    };
    const connect = () =>
        run(async () => {
            window.location.assign((await companyService.getGoogleConnectUrl()).result.url);
        }, "Could not open Google");
    const disconnect = () =>
        run(async () => {
            show((await companyService.disconnectGoogle()).result);
            toastSuccess("Google Calendar disconnected");
        }, "Could not disconnect Google");
    const copy = () =>
        run(async () => {
            await navigator.clipboard.writeText(saved.redirect_uri);
            toastSuccess("Address copied");
        }, "Could not copy. Select the address and copy it.");

    return (
        <section className="max-w-4xl space-y-4 border-t border-gray-200 pt-5">
            <div className="space-y-1">
                <h3 className="text-sm font-semibold text-gray-900">Google Meet for interviews (optional)</h3>
                <p className="text-sm text-gray-600">
                    {saved.connected
                        ? `Connected to ${saved.email || "Google"}. Video interviews are added to this calendar with a Google Meet link.`
                        : saved.client_id
                          ? "The Client ID is saved. Connect your Google account to start automatic Google Meet links."
                          : "Enter the Client ID and Client secret of your Google Cloud project to get automatic Google Meet links. Until then, paste the meeting link in the interview."}
                </p>
            </div>

            <div className="text-sm">
                <p className="text-gray-600">Authorized redirect URI to add in Google Cloud:</p>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                    <code className="break-all rounded bg-gray-100 px-2 py-1 text-xs">{saved.redirect_uri}</code>
                    <Button size="xs" variant="ghost" onClick={copy}>
                        Copy
                    </Button>
                </div>
            </div>

            <FormGrid cols={2}>
                <Input
                    name="client_id"
                    label="Google Client ID"
                    value={form.client_id}
                    onChange={change}
                    placeholder="….apps.googleusercontent.com"
                    autoComplete="off"
                    error={!!errors.client_id}
                    helperText={errors.client_id}
                />
                <div>
                    <Input
                        name="client_secret"
                        label="Google Client Secret"
                        type="password"
                        value={form.client_secret}
                        onChange={change}
                        autoComplete="new-password"
                        error={!!errors.client_secret}
                        helperText={errors.client_secret}
                    />
                    {keepsSecret && !errors.client_secret && (
                        <p className="mt-1 text-xs text-gray-500">Saved. Leave empty to keep it.</p>
                    )}
                </div>
            </FormGrid>
            {saved.connected && clientId !== saved.client_id && (
                <p className="text-sm text-amber-700">After saving a different Client ID, connect Google again.</p>
            )}

            <div className="flex flex-wrap gap-2">
                {changed && (
                    <Button size="sm" onClick={save} disabled={busy}>
                        Save Google Settings
                    </Button>
                )}
                {!changed && saved.client_id && !saved.connected && (
                    <Button size="sm" onClick={connect} disabled={busy}>
                        Connect Google
                    </Button>
                )}
                {saved.connected && (
                    <Button size="sm" variant="outline" onClick={disconnect} disabled={busy}>
                        Disconnect
                    </Button>
                )}
                {saved.client_id && (
                    <Button size="sm" variant="ghost" onClick={remove} disabled={busy}>
                        Remove
                    </Button>
                )}
            </div>
        </section>
    );
}
