# Star Vanguard — 3D Space Shooter

**An advanced 3D arcade space shooter inspired by Star Defender, running entirely in the browser.**
Built with React, Three.js, and Vite — no installs required, no servers, no assets to download: every model, texture, and sound is generated procedurally at runtime.

**Play the demo:** [tools.azaran-code.ir/public/games/star-defender](https://tools.azaran-code.ir/public/games/star-defender/?v1.1)

**[فارسی (Persian)](./README.fa.md)** | English

![Star Vanguard — screenshot](public/intro.png)

| | |
|---|---|
| License | [MIT](./LICENSE) |
| CI | [Build](https://github.com/saeedvir/star-defender-web/actions/workflows/build.yml) |
| Tech | React 19 · Three.js · Vite 8 · TypeScript · Tailwind CSS 4 |

## Features

- **10 campaign missions** across unique 3D environments (outer rim, bio sector, asteroid belt, the hive, dark nebula, alien fleet, reactor core, invasion front), each with themed planets, nebulas, and fog.
- **7 weapons**, including a screen-clearing Nova special: Pulse Autocannon, Emerald Laser, Seeker Missiles, Plasma Cannon, Vanguard Spread, Arc Discharger, Orbital Nova.
- **7 enemy types + 2 multi-phase bosses** (Xeno Guardian — 3 phases, Omega Overlord — 4 phases), with escorts, shielded and elite units.
- **19 power-ups**: weapon unlocks, temporary stat boosts, ammo packs, shield/hull repair, invulnerability, extra lives, score relics.
- **Persistent progression** in `localStorage`: unlocked missions, high score, upgrade points, ship upgrades (hull, shield, weapon core, autoloader, thrusters), and settings.
- **Settings**: 3 difficulty levels, 3 graphics quality levels, music/SFX volume, mute, mouse control toggle.
- **Mobile-first**: virtual joystick + fire button, portrait detection with rotate-to-landscape button, fullscreen support.
- **Procedural everything**: 3D models built from primitives, textures generated on canvas, Web Audio synth for music and SFX.

## Controls

| Action | Desktop | Mobile |
|---|---|---|
| Move | `WASD` / Arrow keys / Mouse | Left virtual joystick |
| Fire | Hold `Space` / Left click | Right FIRE button |
| Select weapon | `1`–`7` | Weapon icons (tap) |
| Cycle weapon | `Q` / `E` or mouse wheel | — |
| Nova / boost | `Shift` | ZAP button |
| Pause | `Esc` / `P` | Pause icon |
| Mute | `M` | Speaker icon |
| Restart mission | `R` | Restart icon |
| Fullscreen | `F` | Fullscreen icon |

Auto-start a mission with `?autostart=1` in the URL.

## Weapons

| # | Weapon | Role | Notes |
|---|---|---|---|
| 1 | Pulse Autocannon | Rapid twin kinetic | Unlocked by default |
| 2 | Emerald Laser | Piercing energy beam | Unlocked in M-02 |
| 3 | Seeker Missiles | Tracking warheads | Ammo-limited |
| 4 | Plasma Cannon | Heavy blast orb | High energy cost |
| 5 | Vanguard Spread | 5-way fan volley | Unlocked in M-03 |
| 6 | Arc Discharger | Chain lightning | Unlocked in M-06 |
| 7 | Orbital Nova | Screen-clear pulse | Special, 5 charges |

## Getting Started

Prerequisites: **Node.js ≥ 22** (or ≥ 20.19).

```bash
git clone https://github.com/saeedvir/star-defender-web.git
cd star-defender-web
npm install
npm run dev        # → http://localhost:3000
```

Other scripts:

| Command | Description |
|---|---|
| `npm run dev` | Dev server (port 3000, `--host` enabled) |
| `npm run build` | Production build → `dist/` |
| `npm run preview` | Preview the production build |
| `npm run lint` | TypeScript type-check (`tsc --noEmit`) |
| `npm test` | Unit tests (Node built-in runner via `tsx`) |

The production build uses a **relative base path**, so `dist/` can be served from any mount point — domain root, subdomain, or a subdirectory (e.g. GitHub Pages).

## Project Structure

```
src/
├── App.tsx                 # React shell: title screen, modals, engine lifecycle
├── main.tsx                # Entry point
├── index.css               # Tailwind + game theme
├── audio/AudioManager.ts   # Procedural Web Audio music & SFX
├── components/             # GameHud, Modals, TitleOverlay, HudIcons
├── data/                   # Weapons, enemies, bosses, missions, power-ups
├── effects/EffectsPool.ts  # Pooled particle/ring effects
├── game/
│   ├── GameEngine.ts       # Core loop, rendering, input, combat
│   ├── rules.ts            # Pure game rules (tested)
│   ├── rules.test.ts       # Unit tests (node:test)
│   ├── SaveManager.ts      # localStorage persistence
│   └── types.ts            # Shared types
├── hooks/useViewportControls.ts  # Fullscreen, orientation, mobile detection
└── world/                  # Three.js scene, models, procedural textures
```

## Testing

Game rules are pure functions in `src/game/rules.ts` with unit tests in
`src/game/rules.test.ts` using Node's built-in test runner:

```bash
npm test
```

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md) and
[CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md). Security issues go through
[SECURITY.md](./SECURITY.md).

## License

[MIT](./LICENSE) — © Saeed Abdollahian

---

*Fan project inspired by [Star Defender](https://www.play2030.com/star-defender/).*
