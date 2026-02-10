import Link from "next/link";

export function Footer() {
  return (
    <footer className="border-t border-border px-6 py-4">
      <div className="flex flex-col items-center justify-between gap-2 text-xs text-muted-foreground sm:flex-row">
        <p>&copy; {new Date().getFullYear()} ClawSecurity. All rights reserved.</p>
        <nav className="flex gap-4">
          <Link href="/terms" className="hover:text-foreground transition-colors">
            Terms of Service
          </Link>
          <Link href="/privacy" className="hover:text-foreground transition-colors">
            Privacy Policy
          </Link>
          <Link href="/disclaimer" className="hover:text-foreground transition-colors">
            Disclaimer
          </Link>
        </nav>
      </div>
      <p className="mt-2 text-center text-[10px] text-muted-foreground/60">
        ClawSecurity is provided &quot;as is&quot; without warranty. Scan results and
        patches are informational only. Use at your own risk.
      </p>
    </footer>
  );
}
