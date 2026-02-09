"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Search } from "lucide-react";

export function ScanForm() {
  const [repoUrl, setRepoUrl] = useState("");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    // placeholder: would POST to /api/v1/scan
  }

  return (
    <form onSubmit={handleSubmit} className="flex w-full gap-2">
      <Input
        type="url"
        placeholder="https://github.com/owner/repo"
        value={repoUrl}
        onChange={(e) => setRepoUrl(e.target.value)}
        className="flex-1"
      />
      <Button type="submit" disabled={!repoUrl}>
        <Search className="mr-2 h-4 w-4" />
        Scan
      </Button>
    </form>
  );
}
