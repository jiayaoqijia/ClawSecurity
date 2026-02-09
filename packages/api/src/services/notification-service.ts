import { createTransport } from "nodemailer";

interface SmtpConfig {
  host: string;
  port: number;
  user: string;
  pass: string;
  from: string;
}

function getSmtpConfig(): SmtpConfig | null {
  const host = process.env["SMTP_HOST"];
  const port = process.env["SMTP_PORT"];
  const user = process.env["SMTP_USER"];
  const pass = process.env["SMTP_PASS"];
  const from = process.env["SMTP_FROM"];

  if (!host || !port || !user || !pass || !from) {
    return null;
  }

  return { host, port: parseInt(port, 10), user, pass, from };
}

export async function sendScanComplete(
  userEmail: string,
  scanId: string,
  findingsCount: number,
  summary: string,
): Promise<void> {
  const subject = `ClawSecurity: Scan ${scanId} Complete - ${findingsCount} findings`;
  const body = [
    `Your security scan has completed.`,
    ``,
    `Scan ID: ${scanId}`,
    `Findings: ${findingsCount}`,
    `Summary: ${summary}`,
    ``,
    `View your results at the ClawSecurity dashboard.`,
  ].join("\n");

  await sendEmail(userEmail, subject, body);
}

export async function sendHighSeverityAlert(
  userEmail: string,
  finding: { id: string; title: string; severity: string; filePath: string },
): Promise<void> {
  const subject = `ClawSecurity Alert: ${finding.severity.toUpperCase()} severity finding detected`;
  const body = [
    `A high-severity security finding has been detected.`,
    ``,
    `Finding ID: ${finding.id}`,
    `Title: ${finding.title}`,
    `Severity: ${finding.severity}`,
    `File: ${finding.filePath}`,
    ``,
    `Review this finding in the ClawSecurity dashboard.`,
  ].join("\n");

  await sendEmail(userEmail, subject, body);
}

async function sendEmail(
  to: string,
  subject: string,
  text: string,
): Promise<void> {
  const config = getSmtpConfig();

  if (!config) {
    console.log(`[notification] ${subject} -> ${to}`);
    console.log(`[notification] ${text}`);
    return;
  }

  const transport = createTransport({
    host: config.host,
    port: config.port,
    secure: config.port === 465,
    auth: { user: config.user, pass: config.pass },
  });

  await transport.sendMail({
    from: config.from,
    to,
    subject,
    text,
  });
}
