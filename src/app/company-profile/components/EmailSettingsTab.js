"use client";

import { useEffect, useState } from "react";
import Input from "@/components/common/Input";
import Select, { MenuItem } from "@/components/common/Select";
import FormGrid from "@/components/common/FormGrid";
import Loader from "@/components/common/Loader";
import { Button } from "@/components/ui/button";
import companyService from "@/services/companyService";
import { toastSuccess, toastError } from "@/utils/toast";
import { validateEmail } from "@/utils/validators";
import ReasonDialog from "../../hrms/candidates/components/ReasonDialog";
import SettingStatus from "./SettingStatus";

const DEFAULT = "default";

const HELP = {
    brevo: "Use the SMTP login and SMTP key from your Brevo account. The sender email must be verified in Brevo.",
    gmail: "Turn on 2-Step Verification for this Google account and create an App Password. The normal password does not work.",
    outlook:
        "Your Microsoft 365 admin must allow Authenticated SMTP for this mailbox. Microsoft is turning this login off by default, so send a test email first.",
    smtp: "Ask your email provider for the server name, port, login ID and password.",
};

const showTime = (value) => new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });

const PASSWORD_LABEL = { brevo: "SMTP Key", gmail: "App Password" };

const toForm = (s) => ({
    provider: s.provider === DEFAULT ? "" : s.provider,
    host: s.host,
    port: String(s.port || 587),
    username: s.username,
    password: "",
    from_email: s.from_email,
    from_name: s.from_name,
    reply_to: s.reply_to,
});

/**
 * The company's own outgoing mail account; without one the platform's account is used.
 * Shows what is active now. The form opens only to set it up or change it.
 */
export default function EmailSettingsTab() {
    const [saved, setSaved] = useState(null);
    const [form, setForm] = useState(null);
    const [editing, setEditing] = useState(false);
    const [ask, setAsk] = useState(null);
    const [errors, setErrors] = useState({});
    const [testTo, setTestTo] = useState("");
    const [loadError, setLoadError] = useState("");
    const [busy, setBusy] = useState(""); // "save" | "test"

    const show = (settings) => {
        setSaved(settings);
        setForm(toForm(settings));
        setErrors({});
        setEditing(false);
        setAsk(null);
    };

    useEffect(() => {
        let cancelled = false;
        companyService
            .getMailSettings()
            .then((res) => !cancelled && show(res.result))
            .catch((err) => !cancelled && setLoadError(err?.response?.data?.message || "Failed to load email settings"));
        return () => {
            cancelled = true;
        };
    }, []);

    if (loadError) return <p className="text-sm text-destructive">{loadError}</p>;
    if (!form) return <Loader />;

    const isDefault = saved.provider === DEFAULT;
    const isCustom = form.provider === "smtp";
    const host = saved.providers.find((p) => p.key === form.provider)?.host || form.host.trim().toLowerCase();
    // The saved password belongs to one login on one server.
    const keepsPassword = saved.has_password && saved.host === host && saved.username === form.username.trim();
    const passwordLabel = PASSWORD_LABEL[form.provider] || "Password";

    const change = (e) => {
        const { name, value } = e.target;
        setForm((prev) => ({ ...prev, [name]: value }));
        setErrors((prev) => ({ ...prev, [name]: undefined }));
    };

    const changeProvider = (e) => {
        const provider = e.target.value;
        // Going back to the saved provider brings its saved values back.
        setForm(
            provider === saved.provider
                ? toForm(saved)
                : { ...toForm(saved), provider, host: "", port: "587", username: "", from_email: "" }
        );
        setErrors({});
    };

    const validate = () => {
        const next = {};
        if (isCustom && !form.host.trim()) next.host = "Mail server is required";
        if (!form.username.trim()) next.username = "Login ID is required";
        if (!form.password && !keepsPassword) next.password = `${passwordLabel} is required`;
        const sender = form.from_email.trim() || form.username.trim();
        if (sender && !validateEmail(sender).isValid) next.from_email = "Enter a valid sender email";
        if (form.reply_to.trim() && !validateEmail(form.reply_to.trim()).isValid) next.reply_to = "Enter a valid email";
        setErrors(next);
        return Object.keys(next).length === 0;
    };

    const store = async (settings, message) => {
        setBusy("save");
        try {
            show((await companyService.saveMailSettings(settings)).result);
            toastSuccess(message);
        } catch (err) {
            toastError(err?.response?.data?.message || "Failed to save email settings");
        } finally {
            setBusy("");
        }
    };

    const save = () => validate() && store(form, "Email settings saved. All emails now go from this account.");
    const useDefault = () =>
        setAsk({
            title: "Use the default system account?",
            text: `Emails will no longer be sent from ${saved.from_email}. The saved login is removed.`,
            button: "Use default account",
            danger: true,
            noReason: true,
            run: () => store({ provider: DEFAULT }, "Emails are now sent from the default system account"),
        });

    const sendTest = async () => {
        if (!validate()) return;
        if (!testTo.trim() || !validateEmail(testTo.trim()).isValid) {
            setErrors((prev) => ({ ...prev, test_to: "Enter a valid email" }));
            return;
        }
        setBusy("test");
        try {
            await companyService.sendTestMail({ ...form, to: testTo.trim() });
            toastSuccess(`Test email sent to ${testTo.trim()}. Please check the inbox and spam folder.`);
        } catch (err) {
            toastError(err?.response?.data?.message || "Failed to send the test email");
        } finally {
            setBusy("");
        }
    };

    const field = (name, label, { hint, ...props } = {}) => (
        <div>
            <Input
                name={name}
                label={label}
                value={form[name]}
                onChange={change}
                error={!!errors[name]}
                helperText={errors[name]}
                {...props}
            />
            {hint && !errors[name] && <p className="mt-1 text-xs text-gray-500">{hint}</p>}
        </div>
    );

    const testEmail = (
        <div className="flex flex-wrap items-start gap-2 border-t border-gray-200 pt-4">
            <div className="w-full max-w-xs">
                <Input
                    name="test_to"
                    label="Send a test email to"
                    value={testTo}
                    onChange={(e) => {
                        setTestTo(e.target.value);
                        setErrors((prev) => ({ ...prev, test_to: undefined }));
                    }}
                    error={!!errors.test_to}
                    helperText={errors.test_to}
                />
            </div>
            <Button className="mt-6" size="sm" variant="outline" onClick={sendTest} disabled={!!busy}>
                {busy === "test" ? "Sending..." : "Send Test Email"}
            </Button>
        </div>
    );

    if (!editing && isDefault) {
        return (
            <SettingStatus
                title="Email sending"
                state="off"
                label="Default account"
                text="Emails are sent from the default system account. You can send them from your own email ID instead."
            >
                <Button size="sm" onClick={() => setEditing(true)}>
                    Set up own email
                </Button>
            </SettingStatus>
        );
    }

    if (!editing) {
        const problem = saved.last_error;
        return (
            <>
                <SettingStatus
                    title="Email sending"
                    state={problem ? "problem" : "active"}
                    label={problem ? "Not working" : "Active"}
                    text={
                        problem
                            ? `The last email could not be sent (${showTime(problem.at)}). ${problem.message}`
                            : `Setup is complete. All emails are sent from ${saved.from_email}.`
                    }
                    rows={[
                        ["Provider", saved.providers.find((p) => p.key === saved.provider)?.label],
                        ["Mail server", saved.provider === "smtp" && `${saved.host}:${saved.port}`],
                        ["Login ID", saved.username],
                        ["Sender", saved.from_name ? `${saved.from_name} (${saved.from_email})` : saved.from_email],
                        ["Replies go to", saved.reply_to || saved.from_email],
                        [PASSWORD_LABEL[saved.provider] || "Password", "Saved securely"],
                        ["Last saved", saved.updated_at && showTime(saved.updated_at)],
                    ]}
                >
                    {testEmail}
                    <div className="flex flex-wrap gap-2">
                        <Button size="sm" variant="outline" onClick={() => setEditing(true)} disabled={!!busy}>
                            Edit
                        </Button>
                        <Button size="sm" variant="ghost" onClick={useDefault} disabled={!!busy}>
                            Use default account
                        </Button>
                    </div>
                </SettingStatus>
                <ReasonDialog ask={ask} busy={!!busy} onClose={() => setAsk(null)} />
            </>
        );
    }

    return (
        <section className="max-w-4xl space-y-4 rounded-lg border border-gray-200 p-4">
            <h3 className="text-base font-semibold text-gray-900">{isDefault ? "Set up own email" : "Edit email settings"}</h3>
            <FormGrid cols={2}>
                <Select name="provider" label="Email Provider" value={form.provider} onChange={changeProvider} clearable={false}>
                    {!form.provider && <MenuItem value="">Select</MenuItem>}
                    {saved.providers.map((p) => (
                        <MenuItem key={p.key} value={p.key}>
                            {p.label}
                        </MenuItem>
                    ))}
                </Select>
            </FormGrid>

            {form.provider && (
                <>
                    <p className="rounded-md bg-blue-50 px-3 py-2 text-sm text-blue-800">{HELP[form.provider]}</p>
                    <FormGrid cols={2}>
                        {isCustom && field("host", "Mail Server", { required: true, placeholder: "smtp.example.com" })}
                        {isCustom && (
                            <Select name="port" label="Port" value={form.port} onChange={change} clearable={false}>
                                {saved.ports.map((p) => (
                                    <MenuItem key={p} value={String(p)}>
                                        {p === 587 ? "587 (recommended)" : p}
                                    </MenuItem>
                                ))}
                            </Select>
                        )}
                        {field("username", form.provider === "brevo" ? "SMTP Login" : "Email ID / Login ID", {
                            required: true,
                            autoComplete: "off",
                        })}
                        {field("password", passwordLabel, {
                            type: "password",
                            required: !keepsPassword,
                            autoComplete: "new-password",
                            placeholder: keepsPassword ? "••••••••••••••••" : undefined,
                            hint: keepsPassword ? "Already saved. Type only to change it." : null,
                        })}
                        {field("from_name", "Sender Name", { placeholder: "HR Department" })}
                        {field("from_email", "Sender Email", { hint: "Leave empty to use the login ID." })}
                        {field("reply_to", "Reply-To Email (optional)", { hint: "Replies go here instead of the sender email." })}
                    </FormGrid>
                    {testEmail}
                </>
            )}

            <div className="flex justify-end gap-2">
                <Button size="sm" variant="outline" onClick={() => show(saved)} disabled={!!busy}>
                    Cancel
                </Button>
                {form.provider && (
                    <Button size="sm" onClick={save} disabled={!!busy}>
                        {busy === "save" ? "Checking and saving..." : "Save Email Settings"}
                    </Button>
                )}
            </div>
        </section>
    );
}
