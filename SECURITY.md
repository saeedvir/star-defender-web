# Security Policy

## Reporting a vulnerability

Please report security issues by opening a **GitHub Security Advisory**:

`Settings → Security → Advisories → New draft advisory`

Do **not** open a public issue for security-sensitive bugs.

## Scope

The game is a fully client-side web app (no backend, no user accounts).
Relevant areas:

- Save data read/write via `localStorage` (`src/game/SaveManager.ts`)
- Input handling and fullscreen/viewport logic (`src/hooks/useViewportControls.ts`)
- Third-party dependencies in `package.json`
