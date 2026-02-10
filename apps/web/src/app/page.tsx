import Link from "next/link";
import {
  Shield,
  ScanSearch,
  Wrench,
  Zap,
  Lock,
  GitBranch,
  BarChart3,
  ArrowRight,
  CheckCircle2,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DemoScanForm } from "@/components/demo-scan-form";

const stats = [
  { label: "Security Rules", value: "200+" },
  { label: "Scan Engines", value: "3" },
  { label: "OWASP Top 10", value: "100%" },
  { label: "Avg Scan Time", value: "<5 min" },
];

const howItWorks = [
  {
    step: 1,
    title: "Submit Your Repo",
    description:
      "Paste a GitHub repository URL to kick off a free security scan.",
    icon: GitBranch,
  },
  {
    step: 2,
    title: "Automated Analysis",
    description:
      "Semgrep, Trivy, and osv-scanner run in parallel inside sandboxed environments.",
    icon: ScanSearch,
  },
  {
    step: 3,
    title: "Review Findings",
    description:
      "Get a prioritized list of vulnerabilities with OWASP classification and severity.",
    icon: BarChart3,
  },
  {
    step: 4,
    title: "Apply Fixes",
    description:
      "AI-generated patches fix vulnerabilities with verification built in.",
    icon: Wrench,
  },
];

const features = [
  {
    title: "Multi-Engine Scanning",
    description:
      "Combines Semgrep, Trivy, and osv-scanner for comprehensive coverage across code, containers, and dependencies.",
    icon: ScanSearch,
  },
  {
    title: "AI-Powered Remediation",
    description:
      "Automated patch generation with verification ensures fixes are correct before you apply them.",
    icon: Wrench,
  },
  {
    title: "OWASP Top 10 Coverage",
    description:
      "Full coverage of the OWASP Top 10 with 12 custom security rules targeting common vulnerability patterns.",
    icon: Shield,
  },
  {
    title: "Sandboxed Execution",
    description:
      "Every scan runs in an isolated microVM so your code never leaves a secure environment.",
    icon: Lock,
  },
  {
    title: "Fast Results",
    description:
      "Parallel engine execution and optimized workflows deliver results in under 5 minutes for most repositories.",
    icon: Zap,
  },
  {
    title: "Flexible Billing",
    description:
      "Free tier for scans. Pro and Enterprise plans for automated fixes, paid via Stripe or USDC on Base.",
    icon: BarChart3,
  },
];

export default function LandingPage() {
  return (
    <div className="space-y-16 pb-12">
      {/* Hero Section */}
      <section className="flex flex-col items-center gap-6 pt-8 text-center">
        <Badge variant="secondary" className="px-4 py-1 text-sm">
          Free security scans for every repository
        </Badge>
        <h1 className="max-w-3xl text-4xl font-bold tracking-tight sm:text-5xl lg:text-6xl">
          Find and fix security vulnerabilities{" "}
          <span className="text-primary">before they ship</span>
        </h1>
        <p className="max-w-2xl text-lg text-muted-foreground">
          ClawSecurity scans your code with Semgrep, Trivy, and osv-scanner,
          then generates verified AI patches to fix what it finds. Free scans,
          subscription-based fixes.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-4">
          <Button asChild size="lg">
            <Link href="/dashboard">
              Go to Dashboard
              <ArrowRight className="ml-2 h-4 w-4" />
            </Link>
          </Button>
          <Button asChild variant="outline" size="lg">
            <Link href="/pricing">View Pricing</Link>
          </Button>
        </div>
      </section>

      {/* Stats Section */}
      <section className="grid grid-cols-2 gap-4 sm:grid-cols-4" data-testid="stats-section">
        {stats.map((stat) => (
          <Card key={stat.label} className="text-center">
            <CardContent className="pt-6">
              <div className="text-3xl font-bold text-primary">{stat.value}</div>
              <p className="mt-1 text-sm text-muted-foreground">{stat.label}</p>
            </CardContent>
          </Card>
        ))}
      </section>

      {/* How It Works Section */}
      <section className="space-y-8">
        <div className="text-center">
          <h2 className="text-3xl font-bold tracking-tight">How It Works</h2>
          <p className="mt-2 text-muted-foreground">
            Four steps from repository URL to secured code
          </p>
        </div>
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4" data-testid="how-it-works">
          {howItWorks.map((item) => (
            <Card key={item.step} className="relative">
              <CardHeader>
                <div className="flex items-center gap-3">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">
                    {item.step}
                  </span>
                  <CardTitle className="text-base">{item.title}</CardTitle>
                </div>
              </CardHeader>
              <CardContent>
                <item.icon className="mb-3 h-8 w-8 text-muted-foreground" />
                <p className="text-sm text-muted-foreground">
                  {item.description}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* Features Section */}
      <section className="space-y-8">
        <div className="text-center">
          <h2 className="text-3xl font-bold tracking-tight">Features</h2>
          <p className="mt-2 text-muted-foreground">
            Everything you need to secure your codebase
          </p>
        </div>
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3" data-testid="features-section">
          {features.map((feature) => (
            <Card key={feature.title}>
              <CardHeader>
                <div className="flex items-center gap-3">
                  <feature.icon className="h-5 w-5 text-primary" />
                  <CardTitle className="text-base">{feature.title}</CardTitle>
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">
                  {feature.description}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* Try It Free Demo Section */}
      <section className="space-y-6" data-testid="demo-section">
        <div className="text-center">
          <h2 className="text-3xl font-bold tracking-tight">Try It Free</h2>
          <p className="mt-2 text-muted-foreground">
            Paste a public GitHub repository URL to run a free security scan --
            no account required.
          </p>
        </div>
        <Card className="mx-auto max-w-2xl">
          <CardContent className="pt-6">
            <DemoScanForm />
            <p className="mt-3 text-center text-xs text-muted-foreground">
              Rate limited to 3 scans per hour. Results available in 2-5
              minutes.
            </p>
          </CardContent>
        </Card>
      </section>

      {/* CTA Section */}
      <section className="rounded-lg border border-border bg-card p-8 text-center" data-testid="cta-section">
        <CheckCircle2 className="mx-auto h-12 w-12 text-primary" />
        <h2 className="mt-4 text-2xl font-bold tracking-tight">
          Ready to secure your code?
        </h2>
        <p className="mx-auto mt-2 max-w-lg text-muted-foreground">
          Start with a free scan -- no credit card required. Upgrade to Pro or
          Enterprise when you need automated fixes.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-4">
          <Button asChild size="lg">
            <Link href="/dashboard">
              Start Free Scan
              <ArrowRight className="ml-2 h-4 w-4" />
            </Link>
          </Button>
          <Button asChild variant="outline" size="lg">
            <Link href="/pricing">Compare Plans</Link>
          </Button>
        </div>
      </section>

      {/* Legal Footer */}
      <footer className="border-t border-border pt-8 text-center text-xs text-muted-foreground">
        <nav className="flex flex-wrap items-center justify-center gap-4">
          <Link href="/terms" className="hover:text-foreground transition-colors">Terms of Service</Link>
          <Link href="/privacy" className="hover:text-foreground transition-colors">Privacy Policy</Link>
          <Link href="/disclaimer" className="hover:text-foreground transition-colors">Disclaimer</Link>
        </nav>
        <p className="mt-3 text-muted-foreground/60">
          &copy; {new Date().getFullYear()} ClawSecurity. All rights reserved. Scan results and
          patches are informational only. Use at your own risk.
        </p>
      </footer>
    </div>
  );
}
