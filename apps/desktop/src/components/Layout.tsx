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
          <svg width="28" height="28" viewBox="0 0 156 156" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path fillRule="evenodd" clipRule="evenodd" d="M31.5331 99.9384C30.2967 100.944 30.3068 102.823 31.5431 103.818L71.2561 135.581C72.8844 136.887 75.2968 135.721 75.2968 133.641V69.6134C75.2968 67.5127 72.8643 66.3568 71.236 67.6836L31.5331 99.9384Z" fill="url(#paint0_linear_33_329)"/>
            <path d="M35.9356 87.4144L29.9953 82.6601C28.7589 81.6651 28.7489 79.7854 29.9852 78.7803L71.2361 45.269C72.8644 43.9422 75.2968 45.1082 75.2968 47.1989V56.7678C75.2968 57.5216 74.9551 58.2252 74.3822 58.6976L39.0616 87.3943C38.157 88.1381 36.8503 88.1381 35.9356 87.4044V87.4144Z" fill="url(#paint1_linear_33_329)"/>
            <path d="M27.9348 61.0898L34.3978 66.2562C35.3125 66.9899 36.6091 66.9799 37.5238 66.2461L74.3722 36.3031C74.9551 35.8307 75.2969 35.117 75.2969 34.3732V24.4927C75.2969 22.402 72.8845 21.2461 71.2562 22.5528L27.9348 57.1999C26.6884 58.195 26.6884 60.0947 27.9348 61.0898Z" fill="url(#paint2_linear_33_329)"/>
            <path d="M84.5242 134.565L138.269 80.8207C139.244 79.8457 139.244 78.2676 138.269 77.3027L84.5242 23.568C82.9562 22 80.2725 23.1057 80.2725 25.327V132.806C80.2725 135.028 82.9562 136.133 84.5242 134.565Z" fill="url(#paint3_linear_33_329)"/>
            <defs>
              <linearGradient id="paint0_linear_33_329" x1="40.4989" y1="124.172" x2="84.9763" y2="93.1337" gradientUnits="userSpaceOnUse"><stop stopColor="#EBAE76"/><stop offset="1" stopColor="#ED8C50"/></linearGradient>
              <linearGradient id="paint1_linear_33_329" x1="34.0058" y1="81.1926" x2="79.1063" y2="49.5107" gradientUnits="userSpaceOnUse"><stop stopColor="#EBAE76"/><stop offset="1" stopColor="#ED8C50"/></linearGradient>
              <linearGradient id="paint2_linear_33_329" x1="32.1664" y1="62.1552" x2="83.2676" y2="21.3265" gradientUnits="userSpaceOnUse"><stop stopColor="#EBAE76"/><stop offset="1" stopColor="#ED8C50"/></linearGradient>
              <linearGradient id="paint3_linear_33_329" x1="66.7031" y1="38.0823" x2="128.017" y2="98.8931" gradientUnits="userSpaceOnUse"><stop stopColor="#EBAE76"/><stop offset="1" stopColor="#ED8C50"/></linearGradient>
            </defs>
          </svg>
          <span className="text-sm font-semibold text-zinc-100">
            ClawSecurity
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
            <a href="https://clawsecurity.altllm.ai/terms" target="_blank" rel="noopener noreferrer" className="hover:text-zinc-400">Terms</a>
            <a href="https://clawsecurity.altllm.ai/privacy" target="_blank" rel="noopener noreferrer" className="hover:text-zinc-400">Privacy</a>
            <a href="https://clawsecurity.altllm.ai/disclaimer" target="_blank" rel="noopener noreferrer" className="hover:text-zinc-400">Disclaimer</a>
          </div>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 overflow-y-auto p-6">{children}</main>
    </div>
  );
}
