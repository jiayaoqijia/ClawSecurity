# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in ClawSecurity itself (not in code you scan with ClawSecurity), please report it responsibly.

**Email**: maintainers@altresear.ch

**Please include**:
- Description of the vulnerability
- Steps to reproduce
- Potential impact
- Suggested fix (if any)

**Do NOT**:
- Open a public issue for security vulnerabilities
- Exploit the vulnerability beyond what is needed to demonstrate it

## Response Timeline

- **Acknowledgment**: Within 48 hours
- **Assessment**: Within 1 week
- **Fix**: As soon as reasonably possible, depending on severity

## Scope

This security policy covers:
- The ClawSecurity web application (clawsecurity.altllm.ai)
- The ClawSecurity desktop application (Tauri)
- The ClawSecurity CLI tool (`clawsec`)
- The backend API (api.clawsecurity.altllm.ai)
- Detection rules and scanning engines

This does **not** cover:
- Vulnerabilities in third-party tools (Semgrep, Trivy, osv-scanner, etc.)
- Vulnerabilities in code you scan with ClawSecurity
- Vulnerabilities in AI agents monitored by ClawSecurity

## Supported Versions

| Version | Supported |
|---------|-----------|
| Latest release | Yes |
| Older versions | No |
