"use client";

import { useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Check, Loader2 } from "lucide-react";
import { createSubscriptionCheckout, ApiError } from "@/lib/api";

const plans = [
  {
    tier: "free" as const,
    name: "Free",
    price: "$0",
    period: "/mo",
    description: "Scan your code for vulnerabilities",
    fixLabel: "Scans only",
    features: [
      "Unlimited security scans",
      "Vulnerability reports",
      "OWASP/CWE classification",
      "Desktop agent monitoring",
    ],
    cta: "Get Started",
    popular: false,
    comingSoon: false,
  },
  {
    tier: "pro" as const,
    name: "Pro",
    price: "$19",
    period: "/mo",
    description: "Automated fix patches for your code",
    fixLabel: "5 fixes/month",
    features: [
      "Unlimited security scans",
      "5 fix patches per month",
      "Priority scan queue",
      "Email support",
    ],
    cta: "Coming Soon",
    popular: true,
    comingSoon: true,
  },
  {
    tier: "enterprise" as const,
    name: "Enterprise",
    price: "$99",
    period: "/mo",
    description: "Unlimited fixes for teams and orgs",
    fixLabel: "Unlimited fixes",
    features: [
      "Everything in Pro",
      "Unlimited fix patches",
      "Team & org management",
      "Dedicated support",
      "Full API access",
      "Custom Semgrep rules",
    ],
    cta: "Coming Soon",
    popular: false,
    comingSoon: true,
  },
];

export default function PricingPage() {
  const router = useRouter();
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubscribe = useCallback(async (tier: string) => {
    if (tier === "free") {
      router.push("/");
      return;
    }
    setError(null);
    setLoading(tier);
    try {
      const { url } = await createSubscriptionCheckout(tier);
      router.push(url);
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : "Failed to start checkout";
      setError(message);
      setLoading(null);
    }
  }, [router]);

  return (
    <div className="space-y-8">
      <div className="text-center">
        <h1 className="text-3xl font-bold tracking-tight">Pricing</h1>
        <p className="mt-2 text-muted-foreground">
          Free security scans. Pay only for automated fix patches.
        </p>
      </div>

      {error && (
        <p className="text-center text-sm text-destructive">{error}</p>
      )}

      <div className="grid gap-6 md:grid-cols-3">
        {plans.map((plan) => (
          <Card
            key={plan.tier}
            className={
              plan.popular
                ? "relative border-primary"
                : ""
            }
          >
            {plan.popular && (
              <Badge className="absolute -top-3 left-1/2 -translate-x-1/2">
                Most Popular
              </Badge>
            )}
            <CardHeader className="text-center">
              <CardTitle className="text-lg">{plan.name}</CardTitle>
              <div className="mt-2">
                <span className="text-4xl font-bold">{plan.price}</span>
                <span className="text-muted-foreground">{plan.period}</span>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                {plan.description}
              </p>
            </CardHeader>
            <CardContent className="space-y-4">
              <Badge variant="outline" className="w-full justify-center py-1">
                {plan.fixLabel}
              </Badge>
              <Separator />
              <ul className="space-y-2">
                {plan.features.map((feature) => (
                  <li
                    key={feature}
                    className="flex items-center gap-2 text-sm"
                  >
                    <Check className="h-4 w-4 text-primary" />
                    {feature}
                  </li>
                ))}
              </ul>
              <Button
                className="w-full"
                variant={plan.popular ? "default" : "outline"}
                disabled={plan.comingSoon || loading !== null}
                onClick={() => handleSubscribe(plan.tier)}
              >
                {loading === plan.tier && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                {plan.cta}
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
