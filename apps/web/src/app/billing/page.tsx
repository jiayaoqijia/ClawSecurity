import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { CreditCard, Wallet, Receipt } from "lucide-react";

const mockPayments = [
  {
    id: "p1",
    date: "2026-02-09",
    description: "Fix: SQL Injection in user query",
    loc: 8,
    amount: 0.08,
    method: "stripe",
    status: "paid",
  },
  {
    id: "p2",
    date: "2026-02-08",
    description: "Fix: Prototype pollution via merge",
    loc: 12,
    amount: 0.12,
    method: "usdc",
    status: "paid",
  },
  {
    id: "p3",
    date: "2026-02-07",
    description: "Fix: Missing rate limiting on auth",
    loc: 24,
    amount: 0.24,
    method: "stripe",
    status: "paid",
  },
];

export default function BillingPage() {
  const totalSpent = mockPayments.reduce((sum, p) => sum + p.amount, 0);
  const totalLoc = mockPayments.reduce((sum, p) => sum + p.loc, 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Billing</h1>
        <p className="text-muted-foreground">
          Payment history and usage
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Total Spent</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              ${totalSpent.toFixed(2)}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">LOC Fixed</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalLoc}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">
              Effective Rate
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">$0.01/LOC</div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Receipt className="h-5 w-5" />
            Payment History
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-0">
            {mockPayments.map((payment, i) => (
              <div key={payment.id}>
                <div className="flex items-center justify-between py-3">
                  <div className="space-y-1">
                    <p className="text-sm font-medium">
                      {payment.description}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {payment.date} &middot; {payment.loc} LOC
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <Badge variant="outline" className="gap-1">
                      {payment.method === "stripe" ? (
                        <CreditCard className="h-3 w-3" />
                      ) : (
                        <Wallet className="h-3 w-3" />
                      )}
                      {payment.method === "stripe" ? "Stripe" : "USDC"}
                    </Badge>
                    <span className="font-mono text-sm font-medium">
                      ${payment.amount.toFixed(2)}
                    </span>
                  </div>
                </div>
                {i < mockPayments.length - 1 && <Separator />}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
