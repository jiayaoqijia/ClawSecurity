"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useGithubIntegrations } from "@/lib/hooks/use-github-integrations";
import { GitBranch, Plus, Trash2, Copy, Check, RefreshCw } from "lucide-react";

function TableSkeleton() {
  return (
    <div className="space-y-3">
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className="flex items-center justify-between py-3">
          <div className="space-y-2">
            <Skeleton className="h-4 w-64" />
            <Skeleton className="h-3 w-32" />
          </div>
          <Skeleton className="h-6 w-20" />
        </div>
      ))}
    </div>
  );
}

export default function IntegrationsPage() {
  const { integrations, addIntegration, removeIntegration, loading, error } =
    useGithubIntegrations();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [repoUrl, setRepoUrl] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [createdSecret, setCreatedSecret] = useState<string | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);

  async function handleAdd() {
    if (!repoUrl.trim()) return;
    setSubmitting(true);
    await addIntegration(repoUrl.trim());
    setSubmitting(false);
    setRepoUrl("");
    setDialogOpen(false);
  }

  function handleCopySecret(secret: string) {
    navigator.clipboard.writeText(secret);
    setCopiedSecret(true);
    setTimeout(() => setCopiedSecret(false), 2000);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Integrations</h1>
        <p className="text-muted-foreground">
          Manage GitHub repository integrations for automated scanning
        </p>
      </div>

      {error && (
        <div className="text-sm text-muted-foreground">
          Using cached data. API unavailable.
        </div>
      )}

      {createdSecret && (
        <Card className="border-green-600/50">
          <CardContent className="flex items-center justify-between p-4">
            <div className="space-y-1">
              <p className="text-sm font-medium">
                Webhook secret created -- copy it now, it will not be shown
                again.
              </p>
              <code className="rounded bg-muted px-2 py-1 font-mono text-xs">
                {createdSecret}
              </code>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleCopySecret(createdSecret)}
            >
              {copiedSecret ? (
                <Check className="mr-1 h-3 w-3" />
              ) : (
                <Copy className="mr-1 h-3 w-3" />
              )}
              {copiedSecret ? "Copied" : "Copy"}
            </Button>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <GitBranch className="h-5 w-5" />
              GitHub Repositories
            </CardTitle>
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
              <DialogTrigger asChild>
                <Button size="sm" className="gap-1">
                  <Plus className="h-3 w-3" />
                  Add Integration
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Add GitHub Integration</DialogTitle>
                  <DialogDescription>
                    Enter the repository URL to connect for automated security
                    scanning.
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 py-4">
                  <Input
                    placeholder="https://github.com/owner/repo"
                    value={repoUrl}
                    onChange={(e) => setRepoUrl(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleAdd();
                    }}
                  />
                </div>
                <DialogFooter>
                  <Button
                    onClick={handleAdd}
                    disabled={!repoUrl.trim() || submitting}
                  >
                    {submitting ? "Adding..." : "Add Repository"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <TableSkeleton />
          ) : integrations.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No integrations configured. Add a GitHub repository to get
              started.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Repository</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead className="w-[80px]" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {integrations.map((integration) => (
                  <TableRow key={integration.id}>
                    <TableCell className="font-medium">
                      {integration.repoUrl}
                    </TableCell>
                    <TableCell>
                      <Badge
                        className={
                          integration.enabled
                            ? "bg-green-600 text-white border-green-600"
                            : "bg-muted text-muted-foreground"
                        }
                      >
                        {integration.enabled ? "Active" : "Disabled"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {new Date(integration.createdAt).toLocaleDateString()}
                    </TableCell>
                    <TableCell>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => removeIntegration(integration.id)}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
