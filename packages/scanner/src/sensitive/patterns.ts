// Sensitive data pattern definitions for secret/key/token detection

export type PatternCategory =
  | "crypto_key"
  | "api_token"
  | "credential"
  | "infrastructure"
  | "communication"
  | "pii";

export interface SensitivePattern {
  id: string;
  name: string;
  description: string;
  regex: RegExp;
  severity: "critical" | "high" | "medium" | "low";
  confidence: number;
  category: PatternCategory;
}

// Sample BIP39 words used to detect mnemonic phrases (first 20 common words)
const BIP39_SAMPLE_WORDS = [
  "abandon", "ability", "able", "about", "above", "absent", "absorb",
  "abstract", "absurd", "abuse", "access", "accident", "account", "accuse",
  "achieve", "acid", "acoustic", "acquire", "across", "act",
  "action", "actor", "actual", "adapt", "add", "addict", "address",
  "adjust", "admit", "adult", "advance", "advice", "aerobic", "affair",
  "afford", "afraid", "again", "age", "agent", "agree",
  "ahead", "aim", "air", "airport", "aisle", "alarm", "album",
  "alcohol", "alert", "alien", "all", "alley", "allow", "almost",
  "alone", "alpha", "already", "also", "alter", "always",
  "amateur", "amazing", "among", "amount", "amused", "analyst", "anchor",
  "ancient", "anger", "angle", "angry", "animal", "ankle", "announce",
  "annual", "another", "answer", "antenna", "antique", "anxiety",
  "any", "apart", "apology", "appear", "apple", "approve", "april",
  "arch", "arctic", "area", "arena", "argue", "arm", "armed",
  "armor", "army", "around", "arrange", "arrest", "arrive",
  "arrow", "art", "artefact", "artist", "artwork", "ask", "aspect",
  "assault", "asset", "assist", "assume", "asthma", "athlete", "atom",
  "attack", "attend", "attitude", "attract", "auction",
  "audit", "august", "aunt", "author", "auto", "autumn", "average",
  "avocado", "avoid", "awake", "aware", "awesome", "awful", "awkward",
  "axis", "baby", "bachelor", "bacon", "badge", "bag", "balance",
  "balcony", "ball", "bamboo", "banana", "banner", "bar", "barely",
  "bargain", "barrel", "base", "basic", "basket", "battle", "beach",
  "bean", "beauty", "because", "become", "beef", "before", "begin",
  "behave", "behind", "believe", "below", "bench", "benefit",
  "best", "betray", "better", "between", "beyond", "bicycle", "bid",
  "bike", "bind", "biology", "bird", "birth", "bitter", "black",
  "blade", "blame", "blanket", "blast", "bleak", "bless", "blind",
  "blood", "blossom", "blow", "blue", "blur", "blush", "board",
  "boat", "body", "boil", "bomb", "bone", "bonus", "book",
  "boost", "border", "boring", "borrow", "boss", "bottom", "bounce",
  "box", "boy", "bracket", "brain", "brand", "brass", "brave",
  "bread", "breeze", "brick", "bridge", "brief", "bright", "bring",
  "brisk", "broccoli", "broken", "bronze", "broom", "brother", "brown",
  "brush", "bubble", "buddy", "budget", "buffalo", "build", "bulb",
  "bulk", "bullet", "bundle", "bunny", "burden", "burger", "burst",
  "bus", "business", "busy", "butter", "buyer", "buzz", "cabbage",
  "cabin", "cable", "cactus", "cage", "cake", "call", "calm",
  "camera", "camp", "can", "canal", "cancel", "candy", "cannon",
  "canoe", "canvas", "canyon", "capable", "capital", "captain", "car",
  "carbon", "card", "cargo", "carpet", "carry", "cart", "case",
  "cash", "casino", "castle", "casual", "cat", "catalog", "catch",
  "category", "cattle", "caught", "cause", "caution", "cave", "ceiling",
  "celery", "cement", "census", "century", "cereal", "certain", "chair",
  "chalk", "champion", "change", "chaos", "chapter", "charge", "chase",
  "cheap", "check", "cheese", "chef", "cherry", "chest", "chicken",
  "chief", "child", "chimney", "choice", "choose", "chronic", "chuckle",
  "chunk", "churn", "citizen", "city", "civil", "claim", "clap",
  "clarify", "claw", "clay", "clean", "clerk", "clever", "click",
  "client", "cliff", "climb", "clinic", "clip", "clock", "clog",
  "close", "cloth", "cloud", "clown", "club", "clump", "cluster",
  "clutch", "coach", "coast", "coconut", "code", "coffee", "coil",
  "coin", "collect", "color", "column", "combine", "come", "comfort",
  "comic", "common", "company", "concert", "conduct", "confirm", "congress",
];

// Build regex fragment: match 12+ words from the BIP39 list separated by spaces
const bip39WordGroup = BIP39_SAMPLE_WORDS.join("|");
const bip39Regex = new RegExp(
  `(?:(?:${bip39WordGroup})\\s+){11,}(?:${bip39WordGroup})`,
  "i",
);

export const SENSITIVE_PATTERNS: SensitivePattern[] = [
  // --- Crypto keys ---
  {
    id: "eth-private-key",
    name: "Ethereum Private Key",
    description: "Ethereum/EVM hex private key (64 hex chars, optionally 0x-prefixed)",
    regex: /(?:0x)[0-9a-fA-F]{64}\b/,
    severity: "critical",
    confidence: 0.85,
    category: "crypto_key",
  },
  {
    id: "bip39-mnemonic",
    name: "BIP39 Mnemonic Phrase",
    description: "12+ word mnemonic seed phrase from the BIP39 word list",
    regex: bip39Regex,
    severity: "critical",
    confidence: 0.9,
    category: "crypto_key",
  },
  {
    id: "bitcoin-wif",
    name: "Bitcoin WIF Private Key",
    description: "Bitcoin Wallet Import Format private key",
    regex: /[5KL][1-9A-HJ-NP-Za-km-z]{50,51}/,
    severity: "critical",
    confidence: 0.85,
    category: "crypto_key",
  },

  // --- API tokens ---
  {
    id: "aws-access-key",
    name: "AWS Access Key ID",
    description: "Amazon Web Services access key identifier",
    regex: /AKIA[0-9A-Z]{16}/,
    severity: "critical",
    confidence: 0.95,
    category: "api_token",
  },
  {
    id: "aws-secret-key",
    name: "AWS Secret Access Key",
    description: "Amazon Web Services secret access key",
    regex: /(?:aws_secret|secret_key)\s*[:=]\s*['"]?[A-Za-z0-9/+=]{40}/i,
    severity: "critical",
    confidence: 0.8,
    category: "api_token",
  },
  {
    id: "github-pat",
    name: "GitHub Personal Access Token",
    description: "GitHub personal access token (ghp_) or GitHub App token (ghs_)",
    regex: /gh[ps]_[A-Za-z0-9_]{36,}/,
    severity: "high",
    confidence: 0.95,
    category: "api_token",
  },
  {
    id: "github-oauth",
    name: "GitHub OAuth Token",
    description: "GitHub OAuth access token",
    regex: /gho_[A-Za-z0-9_]{36,}/,
    severity: "high",
    confidence: 0.95,
    category: "api_token",
  },
  {
    id: "stripe-live-key",
    name: "Stripe Live Secret Key",
    description: "Stripe production API secret key",
    regex: /sk_live_[A-Za-z0-9]{24,}/,
    severity: "critical",
    confidence: 0.95,
    category: "api_token",
  },
  {
    id: "stripe-test-key",
    name: "Stripe Test Secret Key",
    description: "Stripe test/sandbox API secret key",
    regex: /sk_test_[A-Za-z0-9]{24,}/,
    severity: "medium",
    confidence: 0.9,
    category: "api_token",
  },
  {
    id: "anthropic-key",
    name: "Anthropic API Key",
    description: "Anthropic/Claude API secret key",
    regex: /sk-ant-[A-Za-z0-9\-_]{80,}/,
    severity: "critical",
    confidence: 0.95,
    category: "api_token",
  },
  {
    id: "openai-key",
    name: "OpenAI API Key",
    description: "OpenAI API secret key",
    regex: /sk-[A-Za-z0-9]{48,}/,
    severity: "critical",
    confidence: 0.9,
    category: "api_token",
  },
  {
    id: "google-api-key",
    name: "Google API Key",
    description: "Google Cloud / Firebase API key",
    regex: /AIza[0-9A-Za-z_\-]{35}/,
    severity: "high",
    confidence: 0.9,
    category: "api_token",
  },
  {
    id: "sendgrid-key",
    name: "SendGrid API Key",
    description: "SendGrid email service API key",
    regex: /SG\.[A-Za-z0-9_\-]{22}\.[A-Za-z0-9_\-]{43}/,
    severity: "high",
    confidence: 0.95,
    category: "api_token",
  },

  // --- Infrastructure ---
  {
    id: "pem-private-key",
    name: "PEM Private Key",
    description: "PEM-encoded private key header (RSA, EC, DSA, or generic)",
    regex: /-----BEGIN\s(?:RSA\s|EC\s|DSA\s|OPENSSH\s)?PRIVATE\sKEY-----/,
    severity: "critical",
    confidence: 0.99,
    category: "infrastructure",
  },
  {
    id: "ssh-private-key",
    name: "SSH Private Key",
    description: "OpenSSH private key header",
    regex: /-----BEGIN\sOPENSSH\sPRIVATE\sKEY-----/,
    severity: "critical",
    confidence: 0.99,
    category: "infrastructure",
  },
  {
    id: "jwt-token",
    name: "JWT Token",
    description: "JSON Web Token (three base64url segments)",
    regex: /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/,
    severity: "high",
    confidence: 0.85,
    category: "infrastructure",
  },
  {
    id: "database-url",
    name: "Database Connection URL",
    description: "Database connection string with embedded credentials",
    regex: /(postgres|mysql|mongodb|redis):\/\/[^:\s]+:[^@\s]+@/,
    severity: "critical",
    confidence: 0.9,
    category: "infrastructure",
  },
  {
    id: "ip-with-creds",
    name: "IP Address with Credentials",
    description: "URL with embedded credentials pointing to an IP address",
    regex: /https?:\/\/[^:\s]+:[^@\s]+@\d+\.\d+\.\d+\.\d+/,
    severity: "high",
    confidence: 0.85,
    category: "infrastructure",
  },

  // --- Credentials ---
  {
    id: "generic-password",
    name: "Generic Password Assignment",
    description: "Password value assigned in code or configuration",
    regex: /(?:password|passwd|pwd)\s*[:=]\s*['"]?[^\s'"]{8,}/i,
    severity: "high",
    confidence: 0.7,
    category: "credential",
  },
  {
    id: "generic-api-key",
    name: "Generic API Key Assignment",
    description: "API key value assigned in code or configuration",
    regex: /(?:api[_-]?key)\s*[:=]\s*['"]?[A-Za-z0-9_\-]{20,}/i,
    severity: "high",
    confidence: 0.65,
    category: "credential",
  },
  {
    id: "generic-secret",
    name: "Generic Secret Assignment",
    description: "Secret or token value assigned in code or configuration",
    regex: /(?:secret|token)\s*[:=]\s*['"]?[A-Za-z0-9_\-]{20,}/i,
    severity: "high",
    confidence: 0.6,
    category: "credential",
  },

  // --- Communication ---
  {
    id: "slack-token",
    name: "Slack Token",
    description: "Slack bot, user, or app token",
    regex: /xox[bpas]-[A-Za-z0-9\-]{10,}/,
    severity: "high",
    confidence: 0.95,
    category: "communication",
  },
  {
    id: "discord-webhook",
    name: "Discord Webhook URL",
    description: "Discord webhook URL with embedded token",
    regex: /https:\/\/discord(?:app)?\.com\/api\/webhooks\/[0-9]+\/[A-Za-z0-9_\-]+/,
    severity: "high",
    confidence: 0.95,
    category: "communication",
  },
  {
    id: "telegram-bot-token",
    name: "Telegram Bot Token",
    description: "Telegram Bot API authentication token",
    regex: /[0-9]{8,10}:[A-Za-z0-9_\-]{35}/,
    severity: "high",
    confidence: 0.85,
    category: "communication",
  },

  // --- PII ---
  {
    id: "ssn",
    name: "US Social Security Number",
    description: "US Social Security Number in XXX-XX-XXXX format",
    regex: /\b\d{3}-\d{2}-\d{4}\b/,
    severity: "critical",
    confidence: 0.7,
    category: "pii",
  },
  {
    id: "credit-card",
    name: "Credit Card Number",
    description: "Visa, MasterCard, or American Express credit card number",
    regex: /\b(?:4[0-9]{12}(?:[0-9]{3})?|5[1-5][0-9]{14}|3[47][0-9]{13})\b/,
    severity: "critical",
    confidence: 0.75,
    category: "pii",
  },
];
