import { describe, it, expect } from "vitest";
import { detectSensitiveData } from "./detector.js";
import { redactMatch, redactText } from "./redactor.js";
import { SENSITIVE_PATTERNS } from "./patterns.js";
import type { PatternCategory } from "./patterns.js";

// ---- Fake test values (obviously not real secrets) ----

const FAKE_ETH_KEY = "0x" + "a1b2c3d4".repeat(8); // 64 hex chars
const FAKE_AWS_KEY = "AKIA" + "A".repeat(16);
const FAKE_AWS_SECRET = 'aws_secret = "' + "A".repeat(40) + '"';
const FAKE_GITHUB_PAT = "ghp_" + "x".repeat(36);
const FAKE_GITHUB_OAUTH = "gho_" + "y".repeat(36);
const FAKE_STRIPE_LIVE = "sk_live_" + "x".repeat(24);
const FAKE_STRIPE_TEST = "sk_test_" + "t".repeat(24);
const FAKE_ANTHROPIC_KEY = "sk-ant-" + "a".repeat(80);
const FAKE_OPENAI_KEY = "sk-" + "o".repeat(48);
const FAKE_GOOGLE_KEY = "AIza" + "G".repeat(35);
const FAKE_SENDGRID_KEY = "SG." + "a".repeat(22) + "." + "b".repeat(43);
const FAKE_PEM = "-----BEGIN RSA PRIVATE KEY-----";
const FAKE_SSH = "-----BEGIN OPENSSH PRIVATE KEY-----";
const FAKE_JWT =
  "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U";
const FAKE_DB_URL = "postgres://user:password123@localhost:5432/mydb";
const FAKE_GENERIC_PWD = "password = 'supersecret123'";
const FAKE_API_KEY = "api_key = 'ABCDEFghijklmnopqrstuvwxyz1234567890'";
const FAKE_GENERIC_SECRET = "secret = 'abcdefghijklmnopqrstuvwx'";
const FAKE_SLACK = "xoxb-123456789-abcdefghij";
const FAKE_DISCORD =
  "https://discord.com/api/webhooks/123456789/abcdefghijk_LMNOPQRS";
const FAKE_TELEGRAM = "1234567890:ABCDEfghijKLMNOpqrstUVWXyz_12345678";
const FAKE_SSN = "123-45-6789";
const FAKE_VISA = "4111111111111111";
const FAKE_MASTERCARD = "5500000000000004";
const FAKE_AMEX = "371449635398431";
const FAKE_IP_CREDS = "http://admin:secretpass@192.168.1.100";
const FAKE_BITCOIN_WIF = "5HueCGU8rMjxEXxiPuD5BDku4MkFqeZyd4dZ1jvhTVqvbTLvyTJ";

const FAKE_BIP39 =
  "abandon ability able about above absent absorb abstract absurd abuse access accident";

// --- Pattern definition tests ---

describe("SENSITIVE_PATTERNS", () => {
  it("contains at least 25 patterns", () => {
    expect(SENSITIVE_PATTERNS.length).toBeGreaterThanOrEqual(25);
  });

  it("all patterns have required fields", () => {
    for (const p of SENSITIVE_PATTERNS) {
      expect(p.id).toBeTruthy();
      expect(p.name).toBeTruthy();
      expect(p.description).toBeTruthy();
      expect(p.regex).toBeInstanceOf(RegExp);
      expect(["critical", "high", "medium", "low"]).toContain(p.severity);
      expect(p.confidence).toBeGreaterThanOrEqual(0);
      expect(p.confidence).toBeLessThanOrEqual(1);
      expect(p.category).toBeTruthy();
    }
  });

  it("has unique pattern IDs", () => {
    const ids = SENSITIVE_PATTERNS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

// --- Crypto key detection ---

describe("detectSensitiveData - crypto keys", () => {
  it("detects Ethereum private key", () => {
    const matches = detectSensitiveData(`Key: ${FAKE_ETH_KEY}`);
    const eth = matches.find((m) => m.patternId === "eth-private-key");
    expect(eth).toBeDefined();
    expect(eth!.severity).toBe("critical");
    expect(eth!.category).toBe("crypto_key");
  });

  it("detects BIP39 mnemonic phrase", () => {
    const matches = detectSensitiveData(`Seed: ${FAKE_BIP39}`);
    const bip = matches.find((m) => m.patternId === "bip39-mnemonic");
    expect(bip).toBeDefined();
    expect(bip!.severity).toBe("critical");
  });

  it("detects Bitcoin WIF key", () => {
    const matches = detectSensitiveData(`WIF: ${FAKE_BITCOIN_WIF}`);
    const wif = matches.find((m) => m.patternId === "bitcoin-wif");
    expect(wif).toBeDefined();
    expect(wif!.severity).toBe("critical");
  });
});

// --- API token detection ---

describe("detectSensitiveData - API tokens", () => {
  it("detects AWS access key", () => {
    const matches = detectSensitiveData(`aws_key=${FAKE_AWS_KEY}`);
    const aws = matches.find((m) => m.patternId === "aws-access-key");
    expect(aws).toBeDefined();
    expect(aws!.severity).toBe("critical");
    expect(aws!.confidence).toBe(0.95);
  });

  it("detects AWS secret key", () => {
    const matches = detectSensitiveData(FAKE_AWS_SECRET);
    const aws = matches.find((m) => m.patternId === "aws-secret-key");
    expect(aws).toBeDefined();
  });

  it("detects GitHub personal access token", () => {
    const matches = detectSensitiveData(`TOKEN=${FAKE_GITHUB_PAT}`);
    const gh = matches.find((m) => m.patternId === "github-pat");
    expect(gh).toBeDefined();
    expect(gh!.severity).toBe("high");
  });

  it("detects GitHub OAuth token", () => {
    const matches = detectSensitiveData(`oauth=${FAKE_GITHUB_OAUTH}`);
    const gh = matches.find((m) => m.patternId === "github-oauth");
    expect(gh).toBeDefined();
  });

  it("detects Stripe live key", () => {
    const matches = detectSensitiveData(`key=${FAKE_STRIPE_LIVE}`);
    const stripe = matches.find((m) => m.patternId === "stripe-live-key");
    expect(stripe).toBeDefined();
    expect(stripe!.severity).toBe("critical");
  });

  it("detects Stripe test key", () => {
    const matches = detectSensitiveData(`key=${FAKE_STRIPE_TEST}`);
    const stripe = matches.find((m) => m.patternId === "stripe-test-key");
    expect(stripe).toBeDefined();
    expect(stripe!.severity).toBe("medium");
  });

  it("detects Anthropic API key", () => {
    const matches = detectSensitiveData(`ANTHROPIC_KEY=${FAKE_ANTHROPIC_KEY}`);
    const ant = matches.find((m) => m.patternId === "anthropic-key");
    expect(ant).toBeDefined();
    expect(ant!.severity).toBe("critical");
  });

  it("detects OpenAI API key", () => {
    const matches = detectSensitiveData(`OPENAI_KEY=${FAKE_OPENAI_KEY}`);
    const oai = matches.find((m) => m.patternId === "openai-key");
    expect(oai).toBeDefined();
  });

  it("detects Google API key", () => {
    const matches = detectSensitiveData(`key=${FAKE_GOOGLE_KEY}`);
    const g = matches.find((m) => m.patternId === "google-api-key");
    expect(g).toBeDefined();
  });

  it("detects SendGrid API key", () => {
    const matches = detectSensitiveData(`sendgrid=${FAKE_SENDGRID_KEY}`);
    const sg = matches.find((m) => m.patternId === "sendgrid-key");
    expect(sg).toBeDefined();
  });
});

// --- Infrastructure detection ---

describe("detectSensitiveData - infrastructure", () => {
  it("detects PEM private key header", () => {
    const matches = detectSensitiveData(FAKE_PEM);
    const pem = matches.find((m) => m.patternId === "pem-private-key");
    expect(pem).toBeDefined();
    expect(pem!.severity).toBe("critical");
    expect(pem!.confidence).toBe(0.99);
  });

  it("detects SSH private key header", () => {
    const matches = detectSensitiveData(FAKE_SSH);
    const ssh = matches.find((m) => m.patternId === "ssh-private-key");
    expect(ssh).toBeDefined();
  });

  it("detects JWT token", () => {
    const matches = detectSensitiveData(`Bearer ${FAKE_JWT}`);
    const jwt = matches.find((m) => m.patternId === "jwt-token");
    expect(jwt).toBeDefined();
    expect(jwt!.category).toBe("infrastructure");
  });

  it("detects database URL with credentials", () => {
    const matches = detectSensitiveData(FAKE_DB_URL);
    const db = matches.find((m) => m.patternId === "database-url");
    expect(db).toBeDefined();
    expect(db!.severity).toBe("critical");
  });

  it("detects IP address with embedded credentials", () => {
    const matches = detectSensitiveData(FAKE_IP_CREDS);
    const ip = matches.find((m) => m.patternId === "ip-with-creds");
    expect(ip).toBeDefined();
  });
});

// --- Credential detection ---

describe("detectSensitiveData - credentials", () => {
  it("detects generic password assignment", () => {
    const matches = detectSensitiveData(FAKE_GENERIC_PWD);
    const pwd = matches.find((m) => m.patternId === "generic-password");
    expect(pwd).toBeDefined();
    expect(pwd!.severity).toBe("high");
  });

  it("detects generic api_key assignment", () => {
    const matches = detectSensitiveData(FAKE_API_KEY);
    const key = matches.find((m) => m.patternId === "generic-api-key");
    expect(key).toBeDefined();
  });

  it("detects generic secret assignment", () => {
    const matches = detectSensitiveData(FAKE_GENERIC_SECRET);
    const sec = matches.find((m) => m.patternId === "generic-secret");
    expect(sec).toBeDefined();
  });
});

// --- Communication detection ---

describe("detectSensitiveData - communication", () => {
  it("detects Slack token", () => {
    const matches = detectSensitiveData(`slack=${FAKE_SLACK}`);
    const slack = matches.find((m) => m.patternId === "slack-token");
    expect(slack).toBeDefined();
    expect(slack!.category).toBe("communication");
  });

  it("detects Discord webhook URL", () => {
    const matches = detectSensitiveData(FAKE_DISCORD);
    const discord = matches.find((m) => m.patternId === "discord-webhook");
    expect(discord).toBeDefined();
  });

  it("detects Telegram bot token", () => {
    const matches = detectSensitiveData(`bot=${FAKE_TELEGRAM}`);
    const tg = matches.find((m) => m.patternId === "telegram-bot-token");
    expect(tg).toBeDefined();
  });
});

// --- PII detection ---

describe("detectSensitiveData - PII", () => {
  it("detects US SSN", () => {
    const matches = detectSensitiveData(`ssn: ${FAKE_SSN}`);
    const ssn = matches.find((m) => m.patternId === "ssn");
    expect(ssn).toBeDefined();
    expect(ssn!.severity).toBe("critical");
    expect(ssn!.category).toBe("pii");
  });

  it("detects Visa credit card number", () => {
    const matches = detectSensitiveData(`card: ${FAKE_VISA}`);
    const cc = matches.find((m) => m.patternId === "credit-card");
    expect(cc).toBeDefined();
  });

  it("detects MasterCard number", () => {
    const matches = detectSensitiveData(`card: ${FAKE_MASTERCARD}`);
    const cc = matches.find((m) => m.patternId === "credit-card");
    expect(cc).toBeDefined();
  });

  it("detects American Express number", () => {
    const matches = detectSensitiveData(`card: ${FAKE_AMEX}`);
    const cc = matches.find((m) => m.patternId === "credit-card");
    expect(cc).toBeDefined();
  });
});

// --- Filtering ---

describe("detectSensitiveData - filtering", () => {
  it("returns empty array for clean text", () => {
    const matches = detectSensitiveData("Hello, this is perfectly safe text.");
    expect(matches).toEqual([]);
  });

  it("returns empty array for empty string", () => {
    expect(detectSensitiveData("")).toEqual([]);
  });

  it("filters by category", () => {
    const text = `${FAKE_STRIPE_LIVE} and ssn: ${FAKE_SSN}`;
    const matches = detectSensitiveData(text, { categories: ["pii"] });
    expect(matches.length).toBeGreaterThan(0);
    for (const m of matches) {
      expect(m.category).toBe("pii");
    }
  });

  it("filters by multiple categories", () => {
    const text = `${FAKE_STRIPE_LIVE} ${FAKE_SLACK} and ssn: ${FAKE_SSN}`;
    const categories: PatternCategory[] = ["api_token", "communication"];
    const matches = detectSensitiveData(text, { categories });
    for (const m of matches) {
      expect(categories).toContain(m.category);
    }
  });

  it("filters by minConfidence", () => {
    // generic-secret has confidence 0.6, stripe-live has 0.95
    const text = `${FAKE_STRIPE_LIVE} and ${FAKE_GENERIC_SECRET}`;
    const highConf = detectSensitiveData(text, { minConfidence: 0.9 });
    for (const m of highConf) {
      expect(m.confidence).toBeGreaterThanOrEqual(0.9);
    }
  });

  it("high minConfidence yields fewer results", () => {
    const text = `${FAKE_STRIPE_LIVE} and ${FAKE_GENERIC_SECRET}`;
    const all = detectSensitiveData(text, { minConfidence: 0.5 });
    const high = detectSensitiveData(text, { minConfidence: 0.9 });
    expect(high.length).toBeLessThanOrEqual(all.length);
  });
});

// --- Sorting ---

describe("detectSensitiveData - sorting", () => {
  it("sorts critical severity before high severity", () => {
    const text = `${FAKE_SLACK} and ${FAKE_STRIPE_LIVE}`;
    const matches = detectSensitiveData(text);
    expect(matches.length).toBeGreaterThanOrEqual(2);
    const firstCritical = matches.findIndex((m) => m.severity === "critical");
    const firstHigh = matches.findIndex((m) => m.severity === "high");
    if (firstCritical !== -1 && firstHigh !== -1) {
      expect(firstCritical).toBeLessThan(firstHigh);
    }
  });

  it("sorts by confidence descending within same severity", () => {
    // Both critical: aws-access-key (0.95) and eth-private-key (0.85)
    const text = `${FAKE_ETH_KEY} and ${FAKE_AWS_KEY}`;
    const matches = detectSensitiveData(text);
    const criticals = matches.filter((m) => m.severity === "critical");
    for (let i = 1; i < criticals.length; i++) {
      expect(criticals[i]!.confidence).toBeLessThanOrEqual(
        criticals[i - 1]!.confidence,
      );
    }
  });
});

// --- Multiple matches ---

describe("detectSensitiveData - multiple matches", () => {
  it("finds multiple secrets in the same text", () => {
    const text = `
      AWS_KEY=${FAKE_AWS_KEY}
      STRIPE=${FAKE_STRIPE_LIVE}
      DB=${FAKE_DB_URL}
    `;
    const matches = detectSensitiveData(text);
    const ids = matches.map((m) => m.patternId);
    expect(ids).toContain("aws-access-key");
    expect(ids).toContain("stripe-live-key");
    expect(ids).toContain("database-url");
  });

  it("detects duplicate occurrences of the same pattern", () => {
    const text = `key1=${FAKE_AWS_KEY} key2=${FAKE_AWS_KEY}`;
    const matches = detectSensitiveData(text);
    const aws = matches.filter((m) => m.patternId === "aws-access-key");
    expect(aws.length).toBe(2);
  });
});

// --- Redaction ---

describe("redactMatch", () => {
  it("redacts long strings showing first 4 and last 4 chars", () => {
    const result = redactMatch("sk_live_abcdefghijklmnopqrstuvwx");
    expect(result).toBe("sk_l****uvwx");
  });

  it("fully masks strings shorter than 12 characters", () => {
    const result = redactMatch("short_key");
    expect(result).toBe("*********");
  });

  it("handles exactly 12 character strings with partial redaction", () => {
    const result = redactMatch("123456789012");
    expect(result).toBe("1234****9012");
  });

  it("fully masks very short strings", () => {
    const result = redactMatch("abc");
    expect(result).toBe("***");
  });

  it("handles empty string", () => {
    expect(redactMatch("")).toBe("");
  });
});

describe("redactText", () => {
  it("replaces matched regions with REDACTED markers", () => {
    const text = `My key is ${FAKE_AWS_KEY} and done.`;
    const matches = detectSensitiveData(text);
    const redacted = redactText(text, matches);
    expect(redacted).not.toContain(FAKE_AWS_KEY);
    expect(redacted).toContain("[REDACTED:");
  });

  it("replaces all matches in multi-match text", () => {
    const text = `a=${FAKE_AWS_KEY} b=${FAKE_STRIPE_LIVE}`;
    const matches = detectSensitiveData(text);
    const redacted = redactText(text, matches);
    expect(redacted).not.toContain(FAKE_AWS_KEY);
    expect(redacted).not.toContain(FAKE_STRIPE_LIVE);
    // Should contain two REDACTED markers
    const count = (redacted.match(/\[REDACTED:/g) ?? []).length;
    expect(count).toBeGreaterThanOrEqual(2);
  });

  it("returns original text when no matches", () => {
    const text = "Clean text here.";
    expect(redactText(text, [])).toBe(text);
  });

  it("includes pattern name in REDACTED marker", () => {
    const text = `key=${FAKE_STRIPE_LIVE}`;
    const matches = detectSensitiveData(text);
    const redacted = redactText(text, matches);
    expect(redacted).toContain("[REDACTED:Stripe Live Secret Key]");
  });
});

// --- Match metadata ---

describe("detectSensitiveData - match metadata", () => {
  it("includes correct startIndex and endIndex", () => {
    const prefix = "KEY=";
    const text = prefix + FAKE_AWS_KEY;
    const matches = detectSensitiveData(text);
    const aws = matches.find((m) => m.patternId === "aws-access-key");
    expect(aws).toBeDefined();
    expect(aws!.startIndex).toBe(prefix.length);
    expect(aws!.endIndex).toBe(text.length);
  });

  it("matchedText is redacted, not raw", () => {
    const matches = detectSensitiveData(`k=${FAKE_STRIPE_LIVE}`);
    const stripe = matches.find((m) => m.patternId === "stripe-live-key");
    expect(stripe).toBeDefined();
    expect(stripe!.matchedText).not.toBe(FAKE_STRIPE_LIVE);
    expect(stripe!.matchedText).toContain("****");
  });
});
