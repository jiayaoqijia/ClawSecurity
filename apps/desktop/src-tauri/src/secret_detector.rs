use regex::Regex;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum SecretCategory {
    CryptoKey,
    ApiToken,
    Credential,
    Infrastructure,
    Communication,
    Pii,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SecretMatch {
    pub pattern_id: String,
    pub category: SecretCategory,
    pub matched_text: String,
    pub redacted_text: String,
    pub confidence: f64,
    pub line_number: Option<u32>,
    pub context: String,
}

struct SecretPattern {
    id: String,
    category: SecretCategory,
    regex: Regex,
    confidence: f64,
    #[allow(dead_code)]
    description: String,
}

pub struct SecretDetector {
    patterns: Vec<SecretPattern>,
}

impl SecretDetector {
    pub fn new() -> Self {
        let patterns = vec![
            // --- ApiToken patterns ---
            SecretPattern {
                id: "aws-access-key".into(),
                category: SecretCategory::ApiToken,
                regex: Regex::new(r"AKIA[0-9A-Z]{16}").unwrap(),
                confidence: 0.95,
                description: "AWS Access Key ID".into(),
            },
            SecretPattern {
                id: "aws-secret-key".into(),
                category: SecretCategory::ApiToken,
                regex: Regex::new(r"(?i)(?:aws|amazon).{0,20}(?:secret|key).{0,20}['\x22][0-9a-zA-Z/+=]{40}['\x22]").unwrap(),
                confidence: 0.9,
                description: "AWS Secret Access Key".into(),
            },
            SecretPattern {
                id: "github-token".into(),
                category: SecretCategory::ApiToken,
                regex: Regex::new(r"gh[ps]_[A-Za-z0-9_]{36,}").unwrap(),
                confidence: 0.95,
                description: "GitHub Personal Access Token".into(),
            },
            SecretPattern {
                id: "github-fine-grained".into(),
                category: SecretCategory::ApiToken,
                regex: Regex::new(r"github_pat_[A-Za-z0-9_]{82,}").unwrap(),
                confidence: 0.95,
                description: "GitHub Fine-Grained Personal Access Token".into(),
            },
            SecretPattern {
                id: "gitlab-token".into(),
                category: SecretCategory::ApiToken,
                regex: Regex::new(r"glpat-[A-Za-z0-9\-_]{20,}").unwrap(),
                confidence: 0.9,
                description: "GitLab Personal Access Token".into(),
            },
            SecretPattern {
                id: "stripe-secret".into(),
                category: SecretCategory::ApiToken,
                regex: Regex::new(r"sk_(?:live|test)_[A-Za-z0-9]{24,}").unwrap(),
                confidence: 0.95,
                description: "Stripe Secret Key".into(),
            },
            SecretPattern {
                id: "stripe-publishable".into(),
                category: SecretCategory::ApiToken,
                regex: Regex::new(r"pk_(?:live|test)_[A-Za-z0-9]{24,}").unwrap(),
                confidence: 0.8,
                description: "Stripe Publishable Key".into(),
            },
            SecretPattern {
                id: "slack-token".into(),
                category: SecretCategory::Communication,
                regex: Regex::new(r"xox[baprs]-[A-Za-z0-9\-]+").unwrap(),
                confidence: 0.9,
                description: "Slack Token".into(),
            },
            SecretPattern {
                id: "slack-webhook".into(),
                category: SecretCategory::Communication,
                regex: Regex::new(r"https://hooks\.slack\.com/services/[A-Za-z0-9/]+").unwrap(),
                confidence: 0.95,
                description: "Slack Webhook URL".into(),
            },
            SecretPattern {
                id: "npm-token".into(),
                category: SecretCategory::ApiToken,
                regex: Regex::new(r"npm_[A-Za-z0-9]{36}").unwrap(),
                confidence: 0.9,
                description: "NPM Access Token".into(),
            },
            SecretPattern {
                id: "anthropic-key".into(),
                category: SecretCategory::ApiToken,
                regex: Regex::new(r"sk-ant-[A-Za-z0-9\-_]{90,}").unwrap(),
                confidence: 0.95,
                description: "Anthropic API Key".into(),
            },
            SecretPattern {
                id: "openai-key".into(),
                category: SecretCategory::ApiToken,
                regex: Regex::new(r"sk-(?:proj-)?[A-Za-z0-9\-_]{32,}").unwrap(),
                confidence: 0.9,
                description: "OpenAI API Key".into(),
            },
            SecretPattern {
                id: "generic-api-key".into(),
                category: SecretCategory::Credential,
                regex: Regex::new(r"(?i)(?:api[_\-]?key|apikey)\s*[:=]\s*['\x22]?[A-Za-z0-9\-_]{20,}['\x22]?").unwrap(),
                confidence: 0.6,
                description: "Generic API Key Assignment".into(),
            },
            // --- Credential patterns ---
            SecretPattern {
                id: "jwt-token".into(),
                category: SecretCategory::Credential,
                regex: Regex::new(r"eyJ[A-Za-z0-9\-_]+\.eyJ[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_.+/=]+").unwrap(),
                confidence: 0.85,
                description: "JSON Web Token".into(),
            },
            SecretPattern {
                id: "bearer-token".into(),
                category: SecretCategory::Credential,
                regex: Regex::new(r"(?i)bearer\s+[A-Za-z0-9\-._~+/]+=*").unwrap(),
                confidence: 0.7,
                description: "Bearer Token".into(),
            },
            SecretPattern {
                id: "basic-auth".into(),
                category: SecretCategory::Credential,
                regex: Regex::new(r"(?i)basic\s+[A-Za-z0-9+/]{20,}={0,2}").unwrap(),
                confidence: 0.75,
                description: "Basic Auth Header".into(),
            },
            SecretPattern {
                id: "generic-password".into(),
                category: SecretCategory::Credential,
                regex: Regex::new(r#"(?i)(?:password|passwd|pwd)\s*[:=]\s*['\x22][^'\x22]{8,}['\x22]"#).unwrap(),
                confidence: 0.7,
                description: "Generic Password Assignment".into(),
            },
            SecretPattern {
                id: "database-url".into(),
                category: SecretCategory::Credential,
                regex: Regex::new(r"(?i)(?:postgres|mysql|mongodb|redis)://[^\s'\x22]+").unwrap(),
                confidence: 0.9,
                description: "Database Connection URL".into(),
            },
            // --- CryptoKey patterns ---
            SecretPattern {
                id: "rsa-private-key".into(),
                category: SecretCategory::CryptoKey,
                regex: Regex::new(r"-----BEGIN RSA PRIVATE KEY-----").unwrap(),
                confidence: 1.0,
                description: "RSA Private Key".into(),
            },
            SecretPattern {
                id: "ec-private-key".into(),
                category: SecretCategory::CryptoKey,
                regex: Regex::new(r"-----BEGIN EC PRIVATE KEY-----").unwrap(),
                confidence: 1.0,
                description: "EC Private Key".into(),
            },
            SecretPattern {
                id: "openssh-private-key".into(),
                category: SecretCategory::CryptoKey,
                regex: Regex::new(r"-----BEGIN OPENSSH PRIVATE KEY-----").unwrap(),
                confidence: 1.0,
                description: "OpenSSH Private Key".into(),
            },
            SecretPattern {
                id: "ethereum-private-key".into(),
                category: SecretCategory::CryptoKey,
                regex: Regex::new(r"(?i)(?:private|key|secret).{0,20}(?:0x)?[0-9a-fA-F]{64}").unwrap(),
                confidence: 0.6,
                description: "Ethereum Private Key (near keyword)".into(),
            },
            SecretPattern {
                id: "bitcoin-wif".into(),
                category: SecretCategory::CryptoKey,
                regex: Regex::new(r"[5KL][1-9A-HJ-NP-Za-km-z]{50,51}").unwrap(),
                confidence: 0.7,
                description: "Bitcoin WIF Private Key".into(),
            },
            // --- Infrastructure patterns ---
            SecretPattern {
                id: "internal-ip".into(),
                category: SecretCategory::Infrastructure,
                regex: Regex::new(r"(?:10\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])|192\.168)\.\d{1,3}\.\d{1,3}").unwrap(),
                confidence: 0.4,
                description: "Internal/Private IP Address".into(),
            },
            SecretPattern {
                id: "private-key-generic".into(),
                category: SecretCategory::Infrastructure,
                regex: Regex::new(r#"(?i)(?:private[_\-]?key)\s*[:=]\s*['\x22][^'\x22]{10,}['\x22]"#).unwrap(),
                confidence: 0.8,
                description: "Generic Private Key Assignment".into(),
            },
            // --- PII patterns ---
            SecretPattern {
                id: "email-address".into(),
                category: SecretCategory::Pii,
                regex: Regex::new(r"[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}").unwrap(),
                confidence: 0.3,
                description: "Email Address".into(),
            },
            SecretPattern {
                id: "phone-number".into(),
                category: SecretCategory::Pii,
                regex: Regex::new(r"(?:\+?1[-.\s]?)?\(?[0-9]{3}\)?[-.\s]?[0-9]{3}[-.\s]?[0-9]{4}").unwrap(),
                confidence: 0.3,
                description: "Phone Number".into(),
            },
        ];

        SecretDetector { patterns }
    }

    /// Scan a full text block, return all matches with line numbers.
    pub fn scan_text(&self, input: &str) -> Vec<SecretMatch> {
        let mut matches = Vec::new();
        for (line_idx, line) in input.lines().enumerate() {
            let line_matches = self.scan_line(line, (line_idx as u32) + 1);
            matches.extend(line_matches);
        }
        matches
    }

    /// Scan a single line (for streaming use), return matches.
    pub fn scan_line(&self, line: &str, line_num: u32) -> Vec<SecretMatch> {
        let mut matches = Vec::new();
        for pattern in &self.patterns {
            for mat in pattern.regex.find_iter(line) {
                let matched_text = mat.as_str().to_string();
                let redacted_text = redact_value(&matched_text, &pattern.id);
                let context = extract_context(line, mat.start(), mat.end());
                matches.push(SecretMatch {
                    pattern_id: pattern.id.clone(),
                    category: pattern.category.clone(),
                    matched_text,
                    redacted_text,
                    confidence: pattern.confidence,
                    line_number: Some(line_num),
                    context,
                });
            }
        }
        matches
    }

    /// Redact all detected secrets in text.
    pub fn redact(&self, text: &str) -> String {
        let mut result = text.to_string();
        // Collect all matches sorted by position (process in reverse to preserve offsets)
        let mut all_replacements: Vec<(usize, usize, String)> = Vec::new();

        for line in text.lines() {
            for pattern in &self.patterns {
                // Find byte offset of this line in the original text
                let line_start = byte_offset_of_line(text, line);
                for mat in pattern.regex.find_iter(line) {
                    let global_start = line_start + mat.start();
                    let global_end = line_start + mat.end();
                    let redacted = redact_value(mat.as_str(), &pattern.id);
                    all_replacements.push((global_start, global_end, redacted));
                }
            }
        }

        // Sort by start position descending so replacements don't shift offsets
        all_replacements.sort_by(|a, b| b.0.cmp(&a.0));

        // Deduplicate overlapping ranges (keep the first/longest)
        let mut used_ranges: Vec<(usize, usize)> = Vec::new();
        let mut deduped: Vec<(usize, usize, String)> = Vec::new();
        for (start, end, replacement) in all_replacements {
            let overlaps = used_ranges
                .iter()
                .any(|&(s, e)| start < e && end > s);
            if !overlaps {
                used_ranges.push((start, end));
                deduped.push((start, end, replacement));
            }
        }
        // Re-sort descending by start
        deduped.sort_by(|a, b| b.0.cmp(&a.0));

        for (start, end, replacement) in deduped {
            result.replace_range(start..end, &replacement);
        }

        result
    }
}

/// Find byte offset of a line slice within the original text.
fn byte_offset_of_line(text: &str, line: &str) -> usize {
    let text_ptr = text.as_ptr() as usize;
    let line_ptr = line.as_ptr() as usize;
    line_ptr - text_ptr
}

/// Redact a matched value according to the rules.
fn redact_value(value: &str, pattern_id: &str) -> String {
    // Private keys: just replace entirely
    if pattern_id.contains("private-key")
        || pattern_id == "rsa-private-key"
        || pattern_id == "ec-private-key"
        || pattern_id == "openssh-private-key"
    {
        return "[REDACTED PRIVATE KEY]".to_string();
    }

    let len = value.len();
    if len <= 8 {
        // Very short: show first 4 chars, mask the rest
        let visible = &value[..std::cmp::min(4, len)];
        let stars = "*".repeat(len.saturating_sub(4));
        format!("{}{}", visible, stars)
    } else if len < 20 {
        // Medium: show first 4, mask rest
        let visible = &value[..4];
        let stars = "*".repeat(len - 4);
        format!("{}{}", visible, stars)
    } else {
        // Long (>= 20): show first 4 and last 4
        let first = &value[..4];
        let last = &value[len - 4..];
        let stars = "*".repeat(std::cmp::min(len - 8, 16));
        format!("{}{}{}", first, stars, last)
    }
}

/// Extract context around a match: ~40 chars before and after.
fn extract_context(line: &str, start: usize, end: usize) -> String {
    let ctx_before = 40;
    let ctx_after = 40;

    let ctx_start = start.saturating_sub(ctx_before);
    let ctx_end = std::cmp::min(end + ctx_after, line.len());

    // Snap to word boundaries if possible
    let actual_start = if ctx_start > 0 {
        // Find the next space after ctx_start
        match line[ctx_start..start].find(' ') {
            Some(pos) => ctx_start + pos + 1,
            None => ctx_start,
        }
    } else {
        0
    };

    let actual_end = if ctx_end < line.len() {
        // Find the last space before ctx_end
        match line[end..ctx_end].rfind(' ') {
            Some(pos) => end + pos,
            None => ctx_end,
        }
    } else {
        line.len()
    };

    let prefix = if actual_start > 0 { "..." } else { "" };
    let suffix = if actual_end < line.len() { "..." } else { "" };

    format!(
        "{}{}{}",
        prefix,
        &line[actual_start..actual_end],
        suffix
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    fn detector() -> SecretDetector {
        SecretDetector::new()
    }

    #[test]
    fn test_aws_access_key() {
        let d = detector();
        let matches = d.scan_text("AKIAIOSFODNN7EXAMPLE");
        assert!(!matches.is_empty(), "should match AWS access key");
        assert_eq!(matches[0].pattern_id, "aws-access-key");
        assert_eq!(matches[0].category, SecretCategory::ApiToken);
        assert!(matches[0].confidence >= 0.9);
    }

    #[test]
    fn test_github_token() {
        let d = detector();
        let matches = d.scan_text("ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghij");
        assert!(!matches.is_empty(), "should match GitHub token");
        let gh_match = matches.iter().find(|m| m.pattern_id == "github-token");
        assert!(gh_match.is_some(), "should have github-token pattern_id");
    }

    #[test]
    fn test_stripe_key() {
        let d = detector();
        let matches = d.scan_text("sk_live_abcdefghijklmnopqrstuvwx");
        assert!(!matches.is_empty(), "should match Stripe key");
        let s = matches.iter().find(|m| m.pattern_id == "stripe-secret");
        assert!(s.is_some(), "should have stripe-secret pattern_id");
    }

    #[test]
    fn test_jwt() {
        let d = detector();
        let jwt = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U";
        let matches = d.scan_text(jwt);
        let jwt_match = matches.iter().find(|m| m.pattern_id == "jwt-token");
        assert!(jwt_match.is_some(), "should match JWT token");
    }

    #[test]
    fn test_private_key() {
        let d = detector();
        let text = "-----BEGIN RSA PRIVATE KEY-----\nMIIEowIBAAKCAQEA...\n-----END RSA PRIVATE KEY-----";
        let matches = d.scan_text(text);
        let pk = matches.iter().find(|m| m.pattern_id == "rsa-private-key");
        assert!(pk.is_some(), "should match RSA private key");
        assert!((pk.unwrap().confidence - 1.0).abs() < f64::EPSILON);
    }

    #[test]
    fn test_database_url() {
        let d = detector();
        let matches = d.scan_text("postgres://user:pass@localhost:5432/db");
        let db = matches.iter().find(|m| m.pattern_id == "database-url");
        assert!(db.is_some(), "should match database URL");
    }

    #[test]
    fn test_no_false_positive_normal_code() {
        let d = detector();
        let code = "const x = 42; function foo() { return bar; }";
        let matches = d.scan_text(code);
        assert!(matches.is_empty(), "normal code should produce no matches");
    }

    #[test]
    fn test_redaction() {
        let d = detector();
        let input = "my key is AKIAIOSFODNN7EXAMPLE here";
        let redacted = d.redact(input);
        assert!(!redacted.contains("AKIAIOSFODNN7EXAMPLE"), "should redact the key");
        assert!(redacted.contains("AKIA"), "should show first 4 chars");
        assert!(redacted.contains("****"), "should contain mask chars");
    }

    #[test]
    fn test_scan_multiline() {
        let d = detector();
        let text = "line one is safe\nAKIAIOSFODNN7EXAMPLE\nline three is safe";
        let matches = d.scan_text(text);
        assert!(!matches.is_empty());
        let aws = matches.iter().find(|m| m.pattern_id == "aws-access-key").unwrap();
        assert_eq!(aws.line_number, Some(2));
    }

    #[test]
    fn test_anthropic_key() {
        let d = detector();
        // 90+ chars after prefix
        let key = format!("sk-ant-{}", "a".repeat(95));
        let matches = d.scan_text(&key);
        let ak = matches.iter().find(|m| m.pattern_id == "anthropic-key");
        assert!(ak.is_some(), "should match Anthropic API key");
    }

    #[test]
    fn test_openai_key() {
        let d = detector();
        let key = format!("sk-{}", "a".repeat(50));
        let matches = d.scan_text(&key);
        let ok = matches.iter().find(|m| m.pattern_id == "openai-key");
        assert!(ok.is_some(), "should match OpenAI API key");
    }

    #[test]
    fn test_generic_password() {
        let d = detector();
        let matches = d.scan_text(r#"password = "supersecret123""#);
        let pw = matches.iter().find(|m| m.pattern_id == "generic-password");
        assert!(pw.is_some(), "should match generic password");
    }

    #[test]
    fn test_internal_ip() {
        let d = detector();
        let matches = d.scan_text("connect to 192.168.1.100:5432");
        let ip = matches.iter().find(|m| m.pattern_id == "internal-ip");
        assert!(ip.is_some(), "should match internal IP");
    }

    #[test]
    fn test_slack_webhook() {
        let d = detector();
        let matches = d.scan_text("https://hooks.slack.com/services/T00/B00/xxxx");
        let sw = matches.iter().find(|m| m.pattern_id == "slack-webhook");
        assert!(sw.is_some(), "should match Slack webhook");
    }

    #[test]
    fn test_redact_private_key() {
        let d = detector();
        let input = "secret: -----BEGIN RSA PRIVATE KEY-----";
        let redacted = d.redact(input);
        assert!(redacted.contains("[REDACTED PRIVATE KEY]"));
        assert!(!redacted.contains("-----BEGIN RSA PRIVATE KEY-----"));
    }

    #[test]
    fn test_redact_long_token() {
        // Long tokens (>20 chars) should show first 4 and last 4
        let val = "AKIAIOSFODNN7EXAMPLE";
        let result = redact_value(val, "aws-access-key");
        assert!(result.starts_with("AKIA"));
        assert!(result.ends_with("MPLE"));
        assert!(result.contains("****"));
    }

    #[test]
    fn test_redact_short_value() {
        let val = "abcdefgh";
        let result = redact_value(val, "some-pattern");
        assert_eq!(result, "abcd****");
    }

    #[test]
    fn test_context_extraction() {
        let line = "this is a line with AKIAIOSFODNN7EXAMPLE embedded in it";
        let ctx = extract_context(line, 20, 40);
        assert!(ctx.contains("AKIAIOSFODNN7EXAMPLE"));
    }

    #[test]
    fn test_ec_private_key() {
        let d = detector();
        let matches = d.scan_text("-----BEGIN EC PRIVATE KEY-----");
        let ec = matches.iter().find(|m| m.pattern_id == "ec-private-key");
        assert!(ec.is_some(), "should match EC private key");
        assert!((ec.unwrap().confidence - 1.0).abs() < f64::EPSILON);
    }

    #[test]
    fn test_openssh_private_key() {
        let d = detector();
        let matches = d.scan_text("-----BEGIN OPENSSH PRIVATE KEY-----");
        let ssh = matches.iter().find(|m| m.pattern_id == "openssh-private-key");
        assert!(ssh.is_some(), "should match OpenSSH private key");
    }

    #[test]
    fn test_gitlab_token() {
        let d = detector();
        let matches = d.scan_text("glpat-abcdefghijklmnopqrstu");
        let gl = matches.iter().find(|m| m.pattern_id == "gitlab-token");
        assert!(gl.is_some(), "should match GitLab token");
    }

    #[test]
    fn test_bearer_token() {
        let d = detector();
        let matches = d.scan_text("Authorization: Bearer eyJhbGciOiJIUzI1NiJ9");
        let bt = matches.iter().find(|m| m.pattern_id == "bearer-token");
        assert!(bt.is_some(), "should match Bearer token");
    }

    #[test]
    fn test_basic_auth() {
        let d = detector();
        let matches = d.scan_text("Authorization: Basic dXNlcm5hbWU6cGFzc3dvcmQ=");
        let ba = matches.iter().find(|m| m.pattern_id == "basic-auth");
        assert!(ba.is_some(), "should match Basic auth");
    }

    #[test]
    fn test_npm_token() {
        let d = detector();
        let token = format!("npm_{}", "A".repeat(36));
        let matches = d.scan_text(&token);
        let npm = matches.iter().find(|m| m.pattern_id == "npm-token");
        assert!(npm.is_some(), "should match NPM token");
    }

    #[test]
    fn test_email_address() {
        let d = detector();
        let matches = d.scan_text("contact user@example.com for info");
        let em = matches.iter().find(|m| m.pattern_id == "email-address");
        assert!(em.is_some(), "should match email address");
        assert_eq!(em.unwrap().category, SecretCategory::Pii);
    }

    #[test]
    fn test_phone_number() {
        let d = detector();
        let matches = d.scan_text("call (555) 123-4567 for support");
        let ph = matches.iter().find(|m| m.pattern_id == "phone-number");
        assert!(ph.is_some(), "should match phone number");
    }

    #[test]
    fn test_stripe_publishable() {
        let d = detector();
        let matches = d.scan_text("pk_test_abcdefghijklmnopqrstuvwx");
        let pk = matches.iter().find(|m| m.pattern_id == "stripe-publishable");
        assert!(pk.is_some(), "should match Stripe publishable key");
    }

    #[test]
    fn test_generic_api_key() {
        let d = detector();
        let matches = d.scan_text("api_key = 'abcdefghijklmnopqrstuvwxyz'");
        let gk = matches.iter().find(|m| m.pattern_id == "generic-api-key");
        assert!(gk.is_some(), "should match generic API key");
    }

    #[test]
    fn test_private_key_generic_assignment() {
        let d = detector();
        let matches = d.scan_text(r#"private_key = "a1b2c3d4e5f6g7h8i9j0""#);
        let pk = matches.iter().find(|m| m.pattern_id == "private-key-generic");
        assert!(pk.is_some(), "should match generic private key assignment");
    }

    #[test]
    fn test_multiple_secrets_on_one_line() {
        let d = detector();
        let line = "key=AKIAIOSFODNN7EXAMPLE url=postgres://u:p@host/db";
        let matches = d.scan_line(line, 1);
        let ids: Vec<&str> = matches.iter().map(|m| m.pattern_id.as_str()).collect();
        assert!(ids.contains(&"aws-access-key"), "should find AWS key");
        assert!(ids.contains(&"database-url"), "should find database URL");
    }
}
