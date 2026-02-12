import type { ReactNode } from "react";
import { useAppStore, type Page } from "@/lib/store";

const navItems: { page: Page; label: string; icon: string }[] = [
  { page: "dashboard", label: "Dashboard", icon: "\u2302" },
  { page: "monitor", label: "Monitor", icon: "\u25C9" },
  { page: "alerts", label: "Alerts", icon: "\u26A1" },
  { page: "findings", label: "Findings", icon: "\u26A0" },
  { page: "activity", label: "Activity", icon: "\u2691" },
  { page: "quarantine", label: "Quarantine", icon: "\u2718" },
  { page: "rules", label: "Rules", icon: "\u2699" },
  { page: "settings", label: "Settings", icon: "\u2630" },
];

interface LayoutProps {
  children: ReactNode;
}

export function Layout({ children }: LayoutProps) {
  const page = useAppStore((s) => s.page);
  const setPage = useAppStore((s) => s.setPage);
  const stats = useAppStore((s) => s.stats);
  const syncStatus = useAppStore((s) => s.syncStatus);

  return (
    <div className="flex h-screen bg-zinc-950">
      {/* Sidebar */}
      <aside className="flex w-56 flex-col border-r border-zinc-800 bg-zinc-950">
        <div className="flex items-center gap-2 px-4 py-5">
          <div className="h-7 w-7 rounded-lg bg-emerald-600 text-center text-lg font-bold leading-7 text-white">
            C
          </div>
          <span className="text-sm font-semibold text-zinc-100">
            ClawSec Guard
          </span>
        </div>

        <nav className="flex-1 space-y-0.5 px-2">
          {navItems.map((item) => (
            <button
              key={item.page}
              onClick={() => setPage(item.page)}
              className={`flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm transition-colors ${
                page === item.page
                  ? "bg-zinc-800 text-zinc-100"
                  : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
              }`}
            >
              <span className="text-base">{item.icon}</span>
              {item.label}
              {item.page === "findings" && stats.total > 0 && (
                <span className="ml-auto rounded-full bg-red-600/20 px-1.5 py-0.5 text-xs text-red-400">
                  {stats.total}
                </span>
              )}
            </button>
          ))}
        </nav>

        <div className="border-t border-zinc-800 p-3">
          <div className="flex items-center gap-2 text-xs">
            <span
              className={`h-2 w-2 rounded-full ${
                syncStatus.isConnected ? "bg-green-500" : "bg-zinc-600"
              }`}
            />
            <span className="text-zinc-500">
              {syncStatus.isConnected ? "Connected" : "Offline"}
            </span>
            {syncStatus.pendingCount > 0 && (
              <span className="ml-auto text-yellow-500">
                {syncStatus.pendingCount} pending
              </span>
            )}
          </div>
          <div className="mt-2 flex gap-3 text-[10px] text-zinc-600">
            <a href="https://clawsecurity.io/terms" target="_blank" rel="noopener noreferrer" className="hover:text-zinc-400">Terms</a>
            <a href="https://clawsecurity.io/privacy" target="_blank" rel="noopener noreferrer" className="hover:text-zinc-400">Privacy</a>
            <a href="https://clawsecurity.io/disclaimer" target="_blank" rel="noopener noreferrer" className="hover:text-zinc-400">Disclaimer</a>
          </div>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 overflow-y-auto p-6">{children}</main>
    </div>
  );
}
