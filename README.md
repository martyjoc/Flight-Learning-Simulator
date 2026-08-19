# Flight Learning Simulator

A pedagogy-first web flight learning game. Master the basics of a light trainer at **Jandakot (YPJT)**, then (in the full campaign) navigate **Perth** and fly to **Rottnest Island**.

> **Not dual instruction.** This is a training game for practice and confidence-building. It does not replace lessons with a qualified instructor and does not count toward any licence.

## Design

Full product & technical design: [`docs/design.md`](docs/design.md)

**Thin v1 (current ship target):** modules M0–M4 at Jandakot only.  
**Now playable:** 12 required compound rounds (ground school through crosswind) plus optional module challenges and hoop/circuit sandboxes. A miss explains what happened and how to correct it; compound rounds can retry the bit you failed.  
**Next:** helicopter program after this stack is stable — not M5 radio or Perth yet. See [`docs/design.md`](docs/design.md).  
**Platform:** browser (TypeScript, React, Babylon.js).  
**Aircraft:** Cessna 172-class trainer.

## Quick start

```bash
npm install
npm run dev
```

Open the URL printed by Vite (usually `http://localhost:5173`).

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start web app |
| `npm run build` | Production build |
| `npm test` | Unit tests (sim-core, etc.) |
| `npm run typecheck` | TypeScript check all packages |

## Monorepo layout

```
apps/web              React + Babylon client
packages/sim-core     Flight model & systems (DOM-free)
packages/config       Shared geo / aircraft constants
packages/input        Keyboard / mouse / gamepad
packages/lesson-engine  Lesson scoring & coach cues
packages/progress     Local save (IndexedDB)
packages/world        Airports & terrain helpers (design; YPJT constants live in `@fls/config` + `@fls/sim-core`)
```

Lessons are a TypeScript catalog in `packages/lesson-engine` (YAML pipeline is a later content-volume tool, not required for thin v1).

## Phase 0 / 1 / 2 (thin v1) goals

- Disclaimer → campaign hub  
- **M0** ground school + controls in motion  
- **M1** attitude/power, climb/descent, turns (optional challenge)  
- **M2** energy + slow flight, stall (optional challenge)  
- **M3** into the pattern, approach and land, full circuit (optional challenge)  
- **M4** refuse or settle, crosswind (optional challenge)  
- **Sandbox** free flight after M1-B; circuits after M3-A  
- Debrief with a correction card + local save  

```bash
npm test
npm run dev
```
