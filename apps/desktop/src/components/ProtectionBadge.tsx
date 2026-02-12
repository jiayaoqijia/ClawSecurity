interface ProtectionBadgeProps {
  mode: string;
}

const modeConfig: Record<string, { dot: string; label: string; pulse: boolean }> = {
  active: { dot: "bg-green-500", label: "Active", pulse: true },
  paused: { dot: "bg-yellow-500", label: "Paused", pulse: false },
  disabled: { dot: "bg-red-500", label: "Disabled", pulse: false },
};

export function ProtectionBadge({ mode }: ProtectionBadgeProps) {
  const config = modeConfig[mode] ?? modeConfig.disabled;
  return (
    <div className="flex items-center gap-2" title={`Protection: ${config.label}`}>
      <span
        className={`inline-block h-2.5 w-2.5 rounded-full ${config.dot} ${config.pulse ? "animate-pulse" : ""}`}
      />
      <span className="text-xs text-zinc-400">{config.label}</span>
    </div>
  );
}
