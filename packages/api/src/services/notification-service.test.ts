import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// Mock nodemailer
const mockSendMail = vi.fn().mockResolvedValue({ messageId: "test-123" });
vi.mock("nodemailer", () => ({
  createTransport: vi.fn(() => ({
    sendMail: mockSendMail,
  })),
}));

const { sendScanComplete, sendHighSeverityAlert } = await import(
  "./notification-service.js"
);

describe("notification-service", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe("sendScanComplete", () => {
    it("logs to console when SMTP is not configured", async () => {
      const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});

      await sendScanComplete("user@example.com", "scan-001", 5, "Found 5 issues");

      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining("Scan scan-001 Complete"),
      );
      expect(mockSendMail).not.toHaveBeenCalled();

      consoleSpy.mockRestore();
    });

    it("sends email when SMTP is configured", async () => {
      process.env["SMTP_HOST"] = "smtp.example.com";
      process.env["SMTP_PORT"] = "587";
      process.env["SMTP_USER"] = "user";
      process.env["SMTP_PASS"] = "pass";
      process.env["SMTP_FROM"] = "noreply@clawsec.dev";

      await sendScanComplete("user@example.com", "scan-001", 5, "Found 5 issues");

      expect(mockSendMail).toHaveBeenCalledOnce();
      expect(mockSendMail).toHaveBeenCalledWith(
        expect.objectContaining({
          from: "noreply@clawsec.dev",
          to: "user@example.com",
          subject: expect.stringContaining("scan-001"),
          text: expect.stringContaining("5"),
        }),
      );
    });

    it("includes scan details in email body", async () => {
      process.env["SMTP_HOST"] = "smtp.example.com";
      process.env["SMTP_PORT"] = "587";
      process.env["SMTP_USER"] = "user";
      process.env["SMTP_PASS"] = "pass";
      process.env["SMTP_FROM"] = "noreply@clawsec.dev";

      await sendScanComplete("dev@test.com", "scan-xyz", 12, "Multiple vulnerabilities");

      const call = mockSendMail.mock.calls[0]![0] as { text: string; subject: string };
      expect(call.text).toContain("scan-xyz");
      expect(call.text).toContain("12");
      expect(call.text).toContain("Multiple vulnerabilities");
      expect(call.subject).toContain("12 findings");
    });

    it("does not send when partial SMTP config is provided", async () => {
      const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});

      process.env["SMTP_HOST"] = "smtp.example.com";
      // Missing other SMTP vars

      await sendScanComplete("user@example.com", "scan-001", 0, "Clean");

      expect(mockSendMail).not.toHaveBeenCalled();
      expect(consoleSpy).toHaveBeenCalled();

      consoleSpy.mockRestore();
    });
  });

  describe("sendHighSeverityAlert", () => {
    it("logs to console when SMTP is not configured", async () => {
      const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});

      await sendHighSeverityAlert("user@example.com", {
        id: "f-001",
        title: "SQL Injection",
        severity: "critical",
        filePath: "src/db.ts",
      });

      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining("CRITICAL severity"),
      );
      expect(mockSendMail).not.toHaveBeenCalled();

      consoleSpy.mockRestore();
    });

    it("sends email with finding details when SMTP is configured", async () => {
      process.env["SMTP_HOST"] = "smtp.example.com";
      process.env["SMTP_PORT"] = "465";
      process.env["SMTP_USER"] = "user";
      process.env["SMTP_PASS"] = "pass";
      process.env["SMTP_FROM"] = "alerts@clawsec.dev";

      await sendHighSeverityAlert("admin@example.com", {
        id: "f-002",
        title: "Command Injection",
        severity: "high",
        filePath: "src/exec.ts",
      });

      expect(mockSendMail).toHaveBeenCalledOnce();
      expect(mockSendMail).toHaveBeenCalledWith(
        expect.objectContaining({
          from: "alerts@clawsec.dev",
          to: "admin@example.com",
          subject: expect.stringContaining("HIGH severity"),
          text: expect.stringContaining("Command Injection"),
        }),
      );
    });

    it("includes all finding fields in the email body", async () => {
      process.env["SMTP_HOST"] = "smtp.example.com";
      process.env["SMTP_PORT"] = "587";
      process.env["SMTP_USER"] = "user";
      process.env["SMTP_PASS"] = "pass";
      process.env["SMTP_FROM"] = "noreply@clawsec.dev";

      await sendHighSeverityAlert("user@test.com", {
        id: "f-xyz",
        title: "XSS Vulnerability",
        severity: "high",
        filePath: "src/views/page.tsx",
      });

      const call = mockSendMail.mock.calls[0]![0] as { text: string };
      expect(call.text).toContain("f-xyz");
      expect(call.text).toContain("XSS Vulnerability");
      expect(call.text).toContain("high");
      expect(call.text).toContain("src/views/page.tsx");
    });

    it("uppercases severity in subject line", async () => {
      const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});

      await sendHighSeverityAlert("user@example.com", {
        id: "f-001",
        title: "Path Traversal",
        severity: "critical",
        filePath: "src/fs.ts",
      });

      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining("CRITICAL severity"),
      );

      consoleSpy.mockRestore();
    });
  });

  describe("sendEmail (internal)", () => {
    it("uses port 465 as secure", async () => {
      const { createTransport } = await import("nodemailer");

      process.env["SMTP_HOST"] = "smtp.example.com";
      process.env["SMTP_PORT"] = "465";
      process.env["SMTP_USER"] = "user";
      process.env["SMTP_PASS"] = "pass";
      process.env["SMTP_FROM"] = "noreply@clawsec.dev";

      await sendScanComplete("user@example.com", "scan-001", 0, "Clean");

      expect(createTransport).toHaveBeenCalledWith(
        expect.objectContaining({ secure: true }),
      );
    });

    it("uses port 587 as non-secure", async () => {
      const { createTransport } = await import("nodemailer");

      process.env["SMTP_HOST"] = "smtp.example.com";
      process.env["SMTP_PORT"] = "587";
      process.env["SMTP_USER"] = "user";
      process.env["SMTP_PASS"] = "pass";
      process.env["SMTP_FROM"] = "noreply@clawsec.dev";

      await sendScanComplete("user@example.com", "scan-001", 0, "Clean");

      expect(createTransport).toHaveBeenCalledWith(
        expect.objectContaining({ secure: false }),
      );
    });
  });
});
