# Contributing

Thanks for your interest in **Star Vanguard**!

## Development workflow

1. Fork the repository and create a feature branch from `main`.
2. Install dependencies: `npm install` (bun also works via `bun.lock`).
3. Develop with `npm run dev` (port 3000).
4. Before opening a pull request, run:

   ```bash
   npm run lint   # type-check
   npm test        # unit tests
   npm run build   # production build
   ```

5. Keep PRs small and focused, and describe game-mechanic changes clearly
   (wave behavior, weapon stats, mission rewards are all data-driven in
   `src/data/`).

## Code style

- TypeScript strict; keep types in `src/game/types.ts`.
- Game rules that are pure and testable belong in `src/game/rules.ts`,
  with tests in `src/game/rules.test.ts` (Node's built-in test runner via
  `tsx`).
- Balance data (weapons, enemies, missions, power-ups) lives in `src/data/`.

## Commit messages

Use conventional-commit style, e.g. `feat(game): ...`, `fix(viewport): ...`,
`perf: ...`, `docs: ...`, `chore: ...`.
