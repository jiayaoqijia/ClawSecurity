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
  Eye,
  Crosshair,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DemoScanForm } from "@/components/demo-scan-form";

const stats = [
  { label: "Security Rules", value: "200+" },
  { label: "3 Engines, One Verdict", value: "3" },
  { label: "OWASP Coverage", value: "100%" },
  { label: "Full Posture in", value: "<5 min" },
];

const howItWorks = [
  {
    step: 1,
    title: "Connect Your Repo",
    description:
      "Paste a GitHub repository URL to deploy a full security assessment.",
    icon: GitBranch,
  },
  {
    step: 2,
    title: "Autonomous Threat Detection",
    description:
      "Three engines deploy in parallel inside hardened sandboxes to map your complete attack surface.",
    icon: ScanSearch,
  },
  {
    step: 3,
    title: "Prioritized Intelligence",
    description:
      "Get a risk-scored security posture with OWASP classification, severity mapping, and attack path context.",
    icon: Eye,
  },
  {
    step: 4,
    title: "Verified Remediation",
    description:
      "AI-generated patches with built-in verification. One-click fixes proven correct before they touch your code.",
    icon: Wrench,
  },
];

const features = [
  {
    title: "Full-Stack Threat Detection",
    description:
      "Three engines work in parallel to map your entire attack surface — code, containers, and dependencies — in under 5 minutes.",
    icon: Crosshair,
  },
  {
    title: "Autonomous Remediation",
    description:
      "AI-generated patches with built-in verification. One-click fixes that are proven correct before they touch your code.",
    icon: Wrench,
  },
  {
    title: "200+ Rules, Zero Blind Spots",
    description:
      "Full OWASP Top 10 coverage plus custom rules targeting AI-agent-specific vulnerability patterns no other tool catches.",
    icon: Shield,
  },
  {
    title: "Isolated by Design",
    description:
      "Every scan runs inside a Firecracker microVM. Your code never leaves a hardened sandbox. Zero trust, zero exposure.",
    icon: Lock,
  },
  {
    title: "Results at Machine Speed",
    description:
      "Parallel engine execution delivers a complete security posture assessment in under 5 minutes for most repositories.",
    icon: Zap,
  },
  {
    title: "Free Scans, Premium Fixes",
    description:
      "Every scan is free, forever. Verified AI remediation available on Pro and Enterprise plans.",
    icon: BarChart3,
  },
];

export default function LandingPage() {
  return (
    <div className="space-y-16 pb-12">
      {/* Hero Section */}
      <section className="flex flex-col items-center gap-6 pt-8 text-center">
        <Badge variant="secondary" className="px-4 py-1 text-sm">
          Built for the agentic era
        </Badge>
        <h1 className="max-w-3xl text-4xl font-bold tracking-tight sm:text-5xl lg:text-6xl">
          The Security Platform for{" "}
          <span className="text-primary">AI Agent Code</span>
        </h1>
        <p className="max-w-2xl text-lg text-muted-foreground">
          Map your entire attack surface — code, containers, and dependencies —
          then generate verified patches at machine speed. Three engines. 200+
          rules. Zero blind spots.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-4">
          <Button asChild size="lg">
            <Link href="#demo">
              Start a Free Scan
              <ArrowRight className="ml-2 h-4 w-4" />
            </Link>
          </Button>
          <Button asChild variant="outline" size="lg">
            <Link href="#how-it-works">See How It Works</Link>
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
      <section className="space-y-8" id="how-it-works">
        <div className="text-center">
          <h2 className="text-3xl font-bold tracking-tight">How It Works</h2>
          <p className="mt-2 text-muted-foreground">
            From repository URL to full security posture in minutes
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
          <h2 className="text-3xl font-bold tracking-tight">
            Why ClawSecurity
          </h2>
          <p className="mt-2 text-muted-foreground">
            Comprehensive defense for your entire codebase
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

      {/* Demo Section */}
      <section className="space-y-6" id="demo" data-testid="demo-section">
        <div className="text-center">
          <h2 className="text-3xl font-bold tracking-tight">
            Scan Your First Repo
          </h2>
          <p className="mt-2 text-muted-foreground">
            Paste a public GitHub repo URL. Results in under 5 minutes. No
            account required.
          </p>
        </div>
        <Card className="mx-auto max-w-2xl">
          <CardContent className="pt-6">
            <DemoScanForm />
            <p className="mt-3 text-center text-xs text-muted-foreground">
              Rate limited to 3 scans per hour. Full security posture delivered
              in 2-5 minutes.
            </p>
          </CardContent>
        </Card>
      </section>

      {/* CTA Section */}
      <section className="rounded-lg border border-border bg-card p-8 text-center" data-testid="cta-section">
        <CheckCircle2 className="mx-auto h-12 w-12 text-primary" />
        <h2 className="mt-4 text-2xl font-bold tracking-tight">
          Start Defending Your Code Today
        </h2>
        <p className="mx-auto mt-2 max-w-lg text-muted-foreground">
          Every scan is free — no credit card, no setup, no friction. Get your
          complete security posture in minutes.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-4">
          <Button asChild size="lg">
            <Link href="/login">
              Start a Free Scan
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
