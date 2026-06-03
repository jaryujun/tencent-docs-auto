# Platform Installation Reference

This skill is intentionally platform-neutral. The same folder can be copied into each agent's skill location.

GitHub install:

```bash
npx skills add https://github.com/jaryujun/tencent-docs-auto --skill tencent-docs-auto
```

After installation, set the runtime path when the skill is used outside the repository:

```bash
export TENCENT_DOCS_AUTO_HOME="/absolute/path/to/tencent-docs-auto"
```

## Codex

Install into the user skill directory:

```bash
CODEX_SKILLS_DIR="${CODEX_HOME:-$HOME/.codex}/skills"
mkdir -p "$CODEX_SKILLS_DIR"
cp -R skills/tencent-docs-auto "$CODEX_SKILLS_DIR/"
```

## Claude Code

Use a user-level or project-level skill directory:

```bash
mkdir -p "$HOME/.claude/skills"
cp -R skills/tencent-docs-auto "$HOME/.claude/skills/"
```

Project-local installation:

```bash
mkdir -p .claude/skills
cp -R skills/tencent-docs-auto .claude/skills/
```

## OpenClaw

Use the OpenClaw skill directory configured by the local installation.

Recommended project-local layout:

```bash
mkdir -p .agents/skills
cp -R skills/tencent-docs-auto .agents/skills/
```

Recommended user-level layout when supported:

```bash
mkdir -p "$HOME/.openclaw/skills"
cp -R skills/tencent-docs-auto "$HOME/.openclaw/skills/"
```

## Runtime Path

When the skill is installed outside this repository, set:

```bash
export TENCENT_DOCS_AUTO_HOME="/absolute/path/to/tencent-docs-auto"
```

The runner uses this variable to locate the project runtime.
