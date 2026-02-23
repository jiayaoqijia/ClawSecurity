# Contributing to ClawSecurity

Thank you for your interest in improving AI agent security. Contributions are welcome across all surfaces: detection rules, scanning engines, desktop agent, web dashboard, and CLI.

## Getting Started

```bash
# Clone
git clone https://github.com/alt-research/clawsecurity.git
cd clawsecurity

# Install dependencies (Node 22+, pnpm 10+)
pnpm install

# Run all tests (1,749+ TypeScript tests)
pnpm test

# Type-check
pnpm check

# Desktop agent (requires Rust toolchain)
cd apps/desktop && pnpm tauri dev

# Desktop Rust tests (509+ tests)
cd apps/desktop/src-tauri && cargo test
```

## What to Contribute

### Detection Rules & Patterns

- Add new prompt injection detection patterns (`apps/desktop/src-tauri/src/prompt_injection.rs`)
- Add secret/PII detection patterns (`apps/desktop/src-tauri/src/dlp_patterns.rs`, `secret_detector.rs`)
- Add malicious skill signatures (`apps/desktop/src-tauri/src/skill_scanner.rs`)
- Add output threat patterns (`apps/desktop/src-tauri/src/output_monitor.rs`)
- Add custom Semgrep rules (`packages/scanner/rules/`)

### Bug Fixes

- Fix false positives in detection engines
- Fix false negatives — submit evidence of missed threats
- Fix UI/UX issues in the web dashboard or desktop app

### Tool Integrations

- Improve Semgrep, Trivy, or osv-scanner integration (`packages/scanner/`)
- Add new scanning engines

### Documentation

- Improve detection pattern documentation
- Add exploit case studies
- Improve API documentation

## Code Standards

### TypeScript (packages/, apps/web/, apps/desktop/src/)

- ESM imports (`.js` extensions in TypeScript)
- Strict typing — avoid `any`
- Formatting via Oxlint/Oxfmt
- Tests: Vitest with `*.test.ts` naming
- V8 coverage thresholds: 70% lines/branches/functions/statements

### Rust (apps/desktop/src-tauri/)

- Standard `cargo fmt` and `cargo clippy`
- Tests inline with `#[cfg(test)]` modules
- Keep modules under ~500 LOC

### Commit Messages

- Use imperative mood: `scanner: add semgrep integration`
- Scope prefix: `scanner:`, `api:`, `desktop:`, `web:`, `cli:`, `shared:`, `docs:`
- Group related changes; avoid bundling unrelated refactors

## Pull Request Process

1. Fork the repository
2. Create a feature branch (`git checkout -b feat/my-feature`)
3. Write code and tests
4. Ensure all checks pass:
   ```bash
   pnpm check      # Type-check
   pnpm test       # All TypeScript tests
   cd apps/desktop/src-tauri && cargo test  # Rust tests (if applicable)
   ```
5. Submit a pull request

## Quality Checklist

- [ ] All existing tests pass (`pnpm test`)
- [ ] New tests added for new functionality
- [ ] TypeScript compiles without errors (`pnpm check`)
- [ ] Rust compiles without warnings (`cargo clippy`, if applicable)
- [ ] No secrets or credentials committed
- [ ] Self-reviewed the diff for code quality

## Questions?

Open a GitHub issue or email **maintainers@altresear.ch**.
