"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import { useNotificationSettings } from "@/lib/hooks/use-notification-settings";
import type { NotificationSettings } from "@/lib/types";
import { Bell, Save, Check } from "lucide-react";

function SettingsSkeleton() {
  return (
    <div className="space-y-6">
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className="flex items-center justify-between">
          <div className="space-y-2">
            <Skeleton className="h-4 w-48" />
            <Skeleton className="h-3 w-64" />
          </div>
          <Skeleton className="h-6 w-12" />
        </div>
      ))}
    </div>
  );
}

function ToggleSwitch({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background ${
        checked ? "bg-primary" : "bg-muted"
      }`}
    >
      <span
        className={`pointer-events-none block h-5 w-5 rounded-full bg-background shadow-lg ring-0 transition-transform ${
          checked ? "translate-x-5" : "translate-x-0"
        }`}
      />
    </button>
  );
}

const defaultForm: NotificationSettings = {
  emailOnScanComplete: true,
  emailOnHighSeverity: true,
  slackWebhookUrl: null,
};

export default function SettingsPage() {
  const { settings, updateSettings, loading, error } =
    useNotificationSettings();

  const initialForm = settings ?? defaultForm;
  const [form, setForm] = useState<NotificationSettings>(initialForm);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  // Sync form when settings load for the first time
  const [initialized, setInitialized] = useState(false);
  if (settings && !initialized) {
    setForm(settings);
    setInitialized(true);
  }

  function patch(updates: Partial<NotificationSettings>) {
    setForm((prev) => ({ ...prev, ...updates }));
  }

  async function handleSave() {
    setSaving(true);
    setSaved(false);
    await updateSettings(form);
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
        <p className="text-muted-foreground">
          Configure notification preferences
        </p>
      </div>

      {error && (
        <div className="text-sm text-muted-foreground">
          Using default settings. API unavailable.
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Bell className="h-5 w-5" />
            Notification Settings
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <SettingsSkeleton />
          ) : !settings ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              Failed to load settings.
            </p>
          ) : (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div className="space-y-1">
                  <p className="text-sm font-medium">
                    Email on scan complete
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Receive an email when a scan finishes processing
                  </p>
                </div>
                <ToggleSwitch
                  checked={form.emailOnScanComplete}
                  onChange={(checked) =>
                    patch({ emailOnScanComplete: checked })
                  }
                />
              </div>

              <Separator />

              <div className="flex items-center justify-between">
                <div className="space-y-1">
                  <p className="text-sm font-medium">
                    Email on high severity findings
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Get notified immediately when critical or high severity
                    issues are found
                  </p>
                </div>
                <ToggleSwitch
                  checked={form.emailOnHighSeverity}
                  onChange={(checked) =>
                    patch({ emailOnHighSeverity: checked })
                  }
                />
              </div>

              <Separator />

              <div className="space-y-2">
                <div className="space-y-1">
                  <p className="text-sm font-medium">Slack webhook URL</p>
                  <p className="text-xs text-muted-foreground">
                    Send scan notifications to a Slack channel
                  </p>
                </div>
                <Input
                  placeholder="https://hooks.slack.com/services/..."
                  value={form.slackWebhookUrl ?? ""}
                  onChange={(e) =>
                    patch({ slackWebhookUrl: e.target.value || null })
                  }
                />
              </div>

              <div className="flex items-center gap-2 pt-2">
                <Button
                  onClick={handleSave}
                  disabled={saving}
                  className="gap-1"
                >
                  {saved ? (
                    <Check className="h-4 w-4" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  {saving ? "Saving..." : saved ? "Saved" : "Save Settings"}
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
