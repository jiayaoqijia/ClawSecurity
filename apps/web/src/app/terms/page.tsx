export default function TermsPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-3xl font-bold">Terms of Service</h1>
      <p className="text-sm text-muted-foreground">Last updated: February 2026</p>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">1. Acceptance of Terms</h2>
        <p className="text-muted-foreground">
          By accessing or using ClawSecurity (&quot;the Service&quot;), you agree to be bound by
          these Terms of Service. If you do not agree, do not use the Service.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">2. Service Description</h2>
        <p className="text-muted-foreground">
          ClawSecurity provides automated security scanning and remediation tools for
          software codebases. The Service is not a substitute for professional security
          audits, penetration testing, or expert security consultation.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">3. Use at Your Own Risk</h2>
        <p className="text-muted-foreground">
          All scan results, findings, remediation patches, and reports are provided on an
          informational, best-effort basis. You are solely responsible for reviewing,
          validating, and testing any output before applying it to your codebase or making
          security decisions based on it. ClawSecurity does not guarantee the accuracy,
          completeness, or reliability of any scan results or generated patches.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">4. No Warranty</h2>
        <p className="text-muted-foreground">
          THE SERVICE IS PROVIDED &quot;AS IS&quot; AND &quot;AS AVAILABLE&quot; WITHOUT
          WARRANTIES OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO
          WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE,
          NON-INFRINGEMENT, OR THAT THE SERVICE WILL BE UNINTERRUPTED, ERROR-FREE, OR
          SECURE. NO SCAN GUARANTEES DETECTION OF ALL VULNERABILITIES.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">5. Limitation of Liability</h2>
        <p className="text-muted-foreground">
          TO THE MAXIMUM EXTENT PERMITTED BY LAW, CLAWSECURITY AND ITS CONTRIBUTORS,
          OFFICERS, DIRECTORS, EMPLOYEES, AND AGENTS SHALL NOT BE LIABLE FOR ANY INDIRECT,
          INCIDENTAL, SPECIAL, CONSEQUENTIAL, OR PUNITIVE DAMAGES, OR ANY LOSS OF PROFITS,
          DATA, OR GOODWILL, ARISING OUT OF OR RELATED TO YOUR USE OF THE SERVICE,
          REGARDLESS OF THE THEORY OF LIABILITY.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">6. Indemnification</h2>
        <p className="text-muted-foreground">
          You agree to indemnify, defend, and hold harmless ClawSecurity and its
          contributors, officers, directors, employees, and agents from and against any and
          all claims, damages, losses, liabilities, costs, and expenses (including
          reasonable attorneys&apos; fees) arising out of or related to: (a) your use of the
          Service; (b) your application of any scan results, patches, or recommendations
          provided by the Service; (c) your violation of these Terms; or (d) your violation
          of any third-party rights.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">7. User Responsibilities</h2>
        <p className="text-muted-foreground">
          You are responsible for: (a) reviewing all scan findings and remediation patches
          before applying them; (b) maintaining backups of your codebase; (c) ensuring
          compliance with applicable laws and regulations; (d) the security of your account
          credentials; and (e) all activity under your account.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">8. Subscriptions and Payments</h2>
        <p className="text-muted-foreground">
          Paid subscriptions are billed monthly. You may cancel at any time; access continues
          until the end of the billing period. Refunds are not provided for partial billing
          periods. We reserve the right to change pricing with 30 days&apos; notice.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">9. Modifications</h2>
        <p className="text-muted-foreground">
          We may modify these Terms at any time. Continued use of the Service after changes
          constitutes acceptance of the updated Terms.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">10. Termination</h2>
        <p className="text-muted-foreground">
          We reserve the right to suspend or terminate your access to the Service at any time
          for any reason, including violation of these Terms.
        </p>
      </section>
    </div>
  );
}
