# Flight Learning Simulator — Product & Technical Design

| Field | Value |
|-------|--------|
| **Document** | Flight Learning Simulator Design |
| **Author** | Engineering / Product (owners: solo or small team — see Team & Effort) |
| **Date** | 2026-08-12 |
| **Status** | Draft |
| **Version** | 0.3 (CriticalFault severity map + PR graph fix) |
| **Audience** | Engineering, product, curriculum design, art |
| **App identity** | `appVersion` from package.json; `contentHash` of compiled content at build |

---

## Overview

Flight Learning Simulator is a **pedagogy-first, web-first 3D flight training game** that teaches absolute beginners the fundamentals of light aircraft flight using a Cessna 172-class trainer based at Jandakot Airport (YPJT), Western Australia. The product gradually introduces attitudes and movements, circuits, radio work, pilotage navigation across the Perth metro–coast–Rottnest corridor, weather decision-making, and realistic abnormalities—always framed as serious training *entertainment*, not a CASA/RA-Aus approved syllabus substitute.

The recommended technical approach is a **TypeScript monorepo** with a browser client (**React** UI shell + **Babylon.js** on **WebGL2** by default + a custom mid-fidelity flight dynamics layer on the **main thread**), a data-driven lesson engine (YAML/JSON content), and local-first progress storage. Delivery is phased from a vertical slice (straight-and-level over a simplified runway) through a **thin v1** (M0–M4 + YPJT only) and optional **full campaign** (M5–M9 + Perth–Rottnest).

---

## Background & Motivation

### Why this product

Most consumer flight simulators optimize for world fidelity and systems depth (Microsoft Flight Simulator, X-Plane). Most “learn to fly” games either oversimplify to arcade physics or assume the player already wants a full glass-cockpit experience. Absolute beginners—and product owners without flying backgrounds—need:

1. **Scaffolded instruction** with clear mastery gates, not open-ended sandboxes alone.
2. **Practice of concepts that map to** real PPL/RA-Aus fundamentals (attitudes, airspeed control, circuits, radio, nav, weather judgment, emergencies) **without claiming certification, readiness, or loggable time** (see Product Language Policy).
3. **Geographic meaning**: flying somewhere recognizable (Perth, Swan River, Rottnest) creates emotional stakes and pilotage practice that generic islands lack.
4. **Zero install barrier** for first contact: open a URL, start Lesson 1.

### Current state

**Thin v1 hardening (active).** Workspace is a playable TypeScript monorepo: React + Babylon.js client, energy / point-mass 172-class model (`@fls/sim-core`), TypeScript lesson catalog (not YAML), IndexedDB progress. **M0–M4 are 12 required compound rounds** (two or three scored points each) plus optional `*-CH` challenges and hoop/circuit sandboxes at a schematic YPJT 06. Failures write a correction card; compound rounds can retry the failed bit. M5–M9 exist only as curriculum in this document. Flight model is teaching-oriented energy / point-mass, not 6-DOF coefficient tables. Shared circuit geometry lives in `@fls/sim-core` (`CIRCUIT`: LAT vs TO 06, ~2 km finals, painted-strip landing). Next: helicopter program on this stack — not M5 radio or Perth yet. One idea per *phase* inside a round, not one unlock per idea.

### Pain points this design addresses

| Pain | Design response |
|------|-----------------|
| Overwhelming cockpit on day one | Progressive disclosure: coach HUD → simplified panel → full six-pack |
| Boring drills / no sense of progress | Spaced practice, adaptive difficulty, challenge variants, free-flight unlocks |
| Wrong habits from arcade physics | Learning-oriented flight model with correct control→attitude→performance relationships + acceptance suite |
| Scope explosion on world building | LOD tiers; YPJT-first; thin v1 cut; landmark priorities; tile budgets |
| Legal / safety risk | Product language policy; versioned disclaimers; no certification claims |

---

## Goals & Non-Goals

### Goals

**Thin v1 (recommended ship target for first public Early Access):**

- Campaign **M0–M4** (ground school through go-around/crosswind) at YPJT bubble only.
- Web playable at performance targets below; local progress; keyboard+mouse+gamepad.
- Ethics framing and product language policy enforced in UI.

**Full campaign (stretch / Phase 3–4):**

- Modules **M5–M9**: radio, pilotage Perth–coast–Rottnest, weather, failures, capstone.
- Weather and failures after control mastery; optional free-flight random failures.
- Total structured play roughly **8–15 hours** across full campaign + free flight.

### Non-Goals (v1 / full campaign)

- Multiplayer, ATC network, or live traffic simulation.
- Full MSFS-level photogrammetry of Perth CBD or continent-scale streaming.
- CASA Part 61 / RA-Aus syllabus certification or loggable dual time.
- Multi-aircraft fleet in thin v1 (single 172-class only). Optional second types (e.g. electric learner) may be considered later if scope-growth gates are met — see Future consideration: electric learner aircraft. Glass G1000 as default first UI, or jet/turboprop, remain non-goals.
- Account systems, cloud saves (optional export only), monetization backends.
- Blade-element CFD or certified flight-test matching of a specific 172 serial.

### Success metrics (playtest protocol)

These are **playtest protocol measures**, not automated product telemetry (analytics remain off by default). Instrument via facilitator notes + optional **1-click post-lesson survey** (local-only, exportable with debug report).

| Metric | Target | How measured |
|--------|--------|--------------|
| Lesson completion (first 3 structured lessons on default path) | ≥70% of playtesters who finish lesson 1 also finish lesson 3 | Facilitator log / local funnel export |
| Session length comfort | 10–25 min median structured lesson | Wall clock per session |
| Capstone attempt rate (full campaign only) | ≥40% of players who complete Module 4 | Facilitator log |
| Self-report: “I understand what the stick/yoke does” post-M1 (not only M2) | ≥80% agree/strongly agree | 1-click Likert after M1-L06 or M1-PROF |
| Sustained 30 fps mid settings | Mid-range laptop (see Performance) | Debug overlay during playtest |

---

## Product Language Policy

**Applies to:** UI copy, coach text, store/landing pages, README, trailers, playtest scripts.

### Required framing (always)

- First-run modal **blocks flight** until accepted; re-accept when `disclaimerVersion` increments.
- Accessible anytime under Settings → About / Safety.
- Core message outline (legal counsel may refine wording before public URL):
  - This is a **game / training entertainment** product for practicing fundamental concepts.
  - It is **not** dual instruction with a qualified instructor and **not** a substitute for real flight training.
  - It is **not** CASA-, FAA-, or RA-Aus-approved and **does not** grant hours, ratings, or licenses.
  - Real aircraft require authorized instruction; mistakes in a real aircraft can kill.

### Forbidden claims (never appear in product or marketing)

- “You’re ready to fly a real aircraft” / “ready for solo” / “PPL-ready”
- “CASA-aligned syllabus” / “FAA Part 61 syllabus” / “approved training device”
- “Hours count toward…” / “loggable time” / “qualifies as…”
- “Certified” / “flight school equivalent” / “guaranteed skill transfer”
- Implying completion replaces medical, theory exam, or dual time

### Allowed claims

- “Practice fundamental flying concepts”
- “Skills map loosely to topics covered in recreational/PPL training (attitudes, circuits, etc.)”
- “Serious training *game*” / “entertainment with learning goals”
- “Not a substitute for instruction with a qualified instructor”

### Review gates

| Gate | When |
|------|------|
| Internal language checklist | Before first external playtest (Phase 0–1) |
| Marketing + disclaimer pass | Before any **public** URL (including Early Access after thin v1 / Phase 2) |
| Legal consult | Before paid commercial launch or app-store listing; earlier if risk appetite low |

---

## Key Decisions

| # | Decision | Recommendation | Rationale |
|---|----------|----------------|-----------|
| K1 | Primary aircraft | **Cessna 172-class** (fixed gear, high wing; **carbureted model default** for carb-ice teaching). Electric trainer = **future optional type only** (see § Primary aircraft / Future consideration) | Most common real training path for transfer; avoid dual systems tracks before circuits are solid |
| K2 | Home base | **Jandakot YPJT** (v1 primary runway: **06/24 left circuits**, pattern **1000 ft AGL** — see Circuit defaults) | Real training aerodrome; coast/Rottnest progression |
| K3 | Platform | **Web-first** TypeScript; Electron Phase 5 stretch | No install; regional bubble feasible; Unity only if Phase 3 kill criteria fail |
| K4 | Rendering engine | **Babylon.js** | Scene graph, glTF, inspector, WebGPU path available |
| K5 | Flight dynamics | **Custom mid-fidelity 6-DOF + coefficient tables**; provenance + acceptance suite (see §B) | Teaching-correct without study-level cost |
| K6 | Progress storage | **IndexedDB + export/import**; durability UX warnings | Local-first; no accounts v1 |
| K7 | Instructor presentation | **Visual coach + text**; TTS later | Works muted; low cognitive load |
| K8 | Content format | **YAML → JSON** at build | Designer-editable; CI-validated |
| K9 | Multiplayer | **Out of scope v1** | Focus pedagogy |
| K10 | Disclaimer | **Versioned first-run + settings**; Product Language Policy | Ethics + legal risk control |
| K11 | UI framework | **React 18 + React Router** | Hiring pool, ecosystem; solid-router not chosen |
| K12 | Graphics backend | **WebGL2 default**; WebGPU **opt-in** (`experimentalWebGPU: false` by default) | Max hardware compatibility day one |
| K13 | Sim thread | **Main thread** Phase 0–2; optional Worker spike only if sim ms budget fails | Simpler debugging; 50 Hz 6-DOF is light vs render |
| K14 | World coordinates | **Local ENU meters**, origin **YPJT ARP**; heading **true** in sim; Perth mag var constant for display optional | Prevents Phase 3 divergence |
| K15 | Ship cut | **Thin v1 = M0–M4 + YPJT**; full campaign M5–M9 gated | Solo/small-team feasibility |
| K16 | Art sourcing | **Primitives Phase 0; licensed/CC0 kitbash Phase 1+**; blockout landmarks until pilotage tests | Art is long pole—buy before bespoke |
| K17 | Pitch/power teaching | Default coach copy: **“Attitude for performance path; power + attitude together set climb/level/descent”** with SME-editable strings; avoid single-school dogma until EN-AU SME signs off | Schools disagree on “pitch for altitude / power for airspeed” alone |
| K18 | Audio for safety cues | **Minimal procedural WebAudio (stall horn, RPM, UI beeps) required before M2**; rich beds later | M2 mastery depends on horn/buffet |
| K19 | Terrain stack | **Custom DEM tiles** (not Cesium default); spike may reject | Bundle size + offline control |

---

## Team & Effort Assumptions

**Assumed team (default planning basis):**

| Role | FTE | Notes |
|------|-----|-------|
| Full-stack eng (TS/web/sim) | 1.0 | Owner of monorepo, sim, lessons wiring |
| Art / 3D (contractor or hobby) | 0.25 | Aircraft, landmarks, textures; can be burst |
| Curriculum SME (flight instructor) | 0.05–0.1 | Async review of copy, thresholds, radio |
| Product owner | part-time | Scope cuts, playtests |

**Calendar ranges (1.0 eng + 0.25 art; calendar weeks, not ideal person-weeks):**

| Phase | Scope | Est. calendar | Notes |
|-------|--------|---------------|-------|
| **0** Vertical slice | PR-01–16 path; M1-L01 smoke | **4–7 weeks** | Includes flight-model v0 acceptance |
| **1** M0+M1 + sandbox | Ground school, maneuvers | **4–6 weeks** | Art: exterior kit |
| **2** M2–M4 thin v1 | Stalls, circuits, crosswind | **8–14 weeks** | Flight-model ground/flare tuning critical; **thin v1 ship window** |
| **3** Spike + Perth corridor | Terrain pipeline, streaming | **6–12 weeks** | Kill criteria; may stop at stylized corridor |
| **4** M5–M9 full campaign | Radio, nav, weather, failures, capstone | **10–16 weeks** | After Phase 3 pass |
| **5** Polish / Electron | A11y, audio beds, packaging | **4–8 weeks** | Stretch |

**Rough total:** thin v1 **~4–7 months**; full campaign **~9–16 months** solo-led. With 2 engineers, shave ~30–40% if parallel tracks used (see PR Plan).

**Art-heavy / external-dependency PRs:** PR-09 (aircraft), PR-26–28 (terrain/landmarks), PR-34 (Rottnest), PR-38 (cockpit fidelity). Do not schedule these as pure eng-only weeks.

**Risk of fantasy scope:** Full M0–M9 + photoreal Perth on one engineer in “a few months” is **not** this plan. Prefer shipping **thin v1** and treating M5–M9 as a second product slice.

---

## Proposed Design

### Product experience loop

```mermaid
flowchart TB
  subgraph session [Play Session]
    Boot[Boot + Disclaimer] --> Hub[Campaign Hub]
    Hub --> Lesson[Lesson / Drill]
    Hub --> Free[Free Flight Sandbox]
    Lesson --> Brief[Briefing + Objectives]
    Brief --> Fly[Sim Loop + Coach]
    Fly --> Debrief[Debrief + Scores]
    Debrief --> Hub
    Free --> Hub
  end
  Fly --> Mastery{Mastery met?}
  Mastery -->|Yes| Unlock[Unlock next + sandbox flags]
  Mastery -->|Retry / Adapt| Fly
  Unlock --> Hub
```

### High-level architecture

```mermaid
flowchart LR
  subgraph client [Browser Client Main Thread]
    Input[Input Manager]
    Sim[Sim Core Fixed Tick]
    Render[Babylon WebGL2 Renderer]
    UI[React UI Shell]
    Lesson[Lesson Engine]
    Coach[Coach / HUD]
    Save[Progress Store]
    Audio[Audio Minimal / Beds]
  end
  Input --> Sim
  Sim --> Render
  Sim --> Lesson
  Sim --> Audio
  Lesson --> Coach
  Coach --> UI
  Lesson --> Save
  Content[YAML Lessons + World Data] --> Lesson
  Content --> Sim
  Assets[glTF / Terrain Tiles] --> Render
```

### Threading & data ownership

| Concern | Owner | Rule |
|---------|--------|------|
| `SimWorld` mutable state | `sim-core` on **main thread** (v1) | Only `step()`, `reset()`, `applyFailure()`, lesson commands mutate |
| Render | Babylon rAF | Reads **interpolated snapshots** only; never writes sim |
| React UI | React state / store | Subscribes to throttled snapshots (e.g. 10–20 Hz) + lesson events; sends **input intents** and **UI commands** (pause, complete brief) via queues |
| Worker (optional later) | Spike if `step()` &gt; 8 ms p95 | Same pure API; transfer snapshots via structured clone |

### Simulation tick contract

Target: **fixed simulation step 50 Hz** (`dt = 0.02 s`), render decoupled (rAF, interpolate state). On thermal pressure, drop visual quality before dropping below 30 Hz sim (or freeze sim with pause UI if tab backgrounded).

```
each fixed tick:
  1. Input.sample() → ControlSurfaceDeflections + switches
  2. Atmosphere.sample(position, time) → wind, density, visibility, precip
  3. Systems.update(dt) → thrust, electrical, fuel, failures
  4. FlightModel.integrate(dt, forces/moments)  // includes stabilityAssist damping
  5. Collision/ground.contact
  6. LessonEngine.evaluate(snapshot) → score events, coach cues, CriticalFaults
  7. Telemetry.ringBuffer.push(snapshot)
  8. Audio.sync (engine RPM, stall horn, wind, radio)  // minimal path required by M2
```

### Performance targets

| Context | Target |
|---------|--------|
| Mid-range laptop (e.g. M1 / Ryzen 5, 16 GB, integrated or mid GPU) | **≥30 fps** medium preset, 1280×800–1920×1080 |
| High-end desktop | **≥60 fps** high preset |
| Sim step | 50 Hz fixed; `step()` p95 **&lt;8 ms**; never wall stall &gt;100 ms without pause |
| First contentful lesson ready | **&lt;8 s** broadband cached; **&lt;20 s** cold Phase 0 |
| High-detail stream radius | Phase 0–1: **~8 km** airport bubble; Phase 3+: **~15–25 km** high LOD around aircraft |
| Low-detail coverage | Full **YPJT–YRTI corridor ~35 km** great-circle + margin; far tiles low-res out to **~40–50 km** from origin for horizon (not 60–80 km of high-detail streaming) |

### Download / hosting budgets

| Milestone | Total download / cache budget | First-flight payload | Hosting |
|-----------|------------------------------|----------------------|---------|
| Phase 0 | **&lt;30 MB** (app + one aircraft placeholder + runway) | Same | Static host (Cloudflare Pages / S3+CDN / similar) |
| Thin v1 (Phase 2) | **&lt;80 MB** cached | **&lt;40 MB** to first circuit | Same CDN; cache-first service worker optional Phase 5 |
| Phase 3 corridor | **&lt;250–400 MB** full corridor cache | **&lt;50 MB** to reach coast leg (progressive tiles) | CDN tile paths `/tiles/{z}/{x}/{y}.*`; LRU eviction in Cache API / IndexedDB blob store **cap 500 MB** |
| Phase 4 + Rottnest | **&lt;500 MB** total preferred | Progressive | Same |

**Tile format (recommended):** quantized heightmap (e.g. R16 or PNG height) + basis/ktx2 or compressed albedo; manifest JSON with content hash. Offline Electron can embed Phase 0–2; corridor remains download-on-demand.

**License acquisition workflow:** before PR-26, pin DEM source candidates (e.g. SRTM-derived open data, Geoscience Australia products if redistribution permits) in `assets/LICENSES.md` with: source URL, license, allowed derivative use, attribution string. **No** proprietary VFR plate imagery redistributed. Ortho: prefer stylized bake from permitted sources or original paint-over.

### Primary aircraft rationale (Cessna 172-class)

- Matches the real training ecosystem around Jandakot-style GA fields.
- Fixed tricycle gear simplifies early ground handling vs taildraggers.
- High wing improves downward visibility for circuit and pilotage teaching.
- Systems: fixed-pitch prop model default, flaps (0/10/20/30), **carb heat**, vacuum + electrical instruments, single nav/com simplification.
- **In-sim designation:** `aircraft/c172-trainer`; UI display name **“FLS Skytrainer 172”** (avoid trademarked “Cessna” in store copy unless licensed).

### Future consideration: electric learner aircraft (out of thin v1)

Electric two-seat trainers are increasingly used for early dual and short-circuit work in some schools. They are **not** the primary aircraft for this product in thin v1 or the default full campaign path.

**Why piston 172-class stays primary**

- Stronger match to the common “next real aeroplane” for Perth / Jandakot-style recreational and PPL-adjacent paths.
- Core M0–M4 skills (attitudes, airspeed, stalls, circuits) transfer independently of powerplant; dual-tracking systems early costs scope without improving those lessons.
- Piston-specific teaching content (carb heat, mixture culture, partial-power roughness) remains useful later modules; electric replaces that with a different systems story rather than simplifying the whole syllabus.

**When to reconsider (scope-growth gates)**

Revisit an electric variant only if one or more hold:

1. Thin v1 (M0–M4 circuits/crosswind) is shipped and flight feel / pedagogy are stable.
2. Product scope expands (second engineer, partner school, or explicit “multi-type” roadmap).
3. A clear audience path: players who will actually fly electric next, or brand positioning as multi-powerplant training.
4. Art and systems bandwidth exist without starving Perth corridor / capstone quality.

**If greenlit later — recommended shape (not committed work)**

| Item | Intent |
|------|--------|
| Role | **Optional second type**, unlocked after core control mastery (e.g. post M3/M4), not a parallel beginner track |
| Airframe | Generic light electric trainer (trademark-safe display name); high- or low-wing TBD at spike time |
| Shared lessons | Same attitude, circuit, and radio objectives where possible — “same sky, different machine” |
| Distinct systems | Battery / energy budget UI; power lever response (near-instant thrust); no mixture/carb heat; energy-limited sortie design |
| Failures | Power curtailment / electrical limits first; retain glide and forced-landing judgment from piston path |
| Coach / audio | Quieter airframe → less RPM/vibration feedback; coach and instruments must carry power-state cues |
| Architecture | Separate `aircraft/*` config + systems plugin behind existing `sim-core` interfaces; **do not** fork the lesson engine |
| Non-goal unless demand proven | Making electric the *only* default campaign aircraft |

**Decision status:** parked. Primary remains **K1 (172-class)**. Electric is a **future option**, not Phase 0–2 scope, and not required for thin v1 ship.

### World / geodetic coordinate contract

| Item | Contract |
|------|----------|
| Frame | **Local ENU** (x east, y up, z north) in **meters** |
| Origin | **YPJT Aerodrome Reference Point** (lat/lon/alt from world airport def); `originEcef` derived at build |
| Orientation | Body quaternion maps to ENU; Euler helpers for HUD |
| Altitude | `altitudeFt` = geometric height above **mean sea level** approximation (origin elev + ENU y, ISA-related); `aglFt` from terrain sample |
| Heading | **True heading** in sim and evaluators; `magVariationDeg` constant for Perth region (e.g. ~−1° to −2° — pin from world data) only for optional mag compass display |
| Distances | Checkpoints in **NM**; convert with **1852 m/NM** in `packages/config` |
| Airport defs | `packages/world/airports/*.json` store WGS84 + precomputed ENU corners |

```typescript
// packages/config/src/geo.ts
export const METERS_PER_NM = 1852;
export const FT_PER_M = 3.280839895;
export interface GeoOrigin {
  name: 'YPJT_ARP';
  latDeg: number;
  lonDeg: number;
  elevM: number;
  magVariationDeg: number; // true = mag + variation (convention documented in code)
}
```

---

## A. Learning Curriculum

### Design principles

1. **One primary idea per phase** inside a compound round (2–3 scored points). Secondary skills practiced, not introduced as extra unlocks.
2. **Tell → show → do → debrief** with coach verbosity that decays as mastery rises.
3. **Mastery gates** are quantitative where possible; soft skills use rubric scores.
4. **Spaced practice:** later modules re-test earlier skills under load.
5. **Optional free flight** unlocks after defined modules.
6. **Skip-ahead:** `M{n}-PROF` for experienced players (assists restricted — see Assist schedule).
7. **Safety pedagogy:** recovery first; soft freeze + debrief; no gore.
8. **Thin v1 default path:** M0→M4; M5+ locked until full-campaign flag / content present.

### Session length

- Structured lesson: **12–20 minutes** median (UI soft cap 25 min with save).
- Drills: 2–5 minutes each.
- Capstone: **25–40 minutes** multi-leg with mid-save; **legs independently scorable**.

### ID scheme

```
module: M{0-9}
lesson: M{n}-L{nn}          e.g. M2-L03
drill:  M{n}-L{nn}-D{nn}
gate:   M{n}-G{nn}
sandbox unlock: SB-{slug}
proficiency: M{n}-PROF
critical fault: CriticalFault enum in lesson-engine
```

### CriticalFault taxonomy

Not every `CriticalFault` fails every attempt. Each code has a **default severity**; lessons may elevate `lessonScoped` codes to veto for that lesson only. Scoring engine resolves:

```
effectiveSeverity = lessonOverride[code] ?? defaultSeverity[code]
failedCritical   = any emitted fault with effectiveSeverity === 'alwaysVeto'
// scoreOnly: apply FAULT_SCORE_PENALTY; do NOT set failedCritical
// lessonScoped: scoreOnly unless this lesson's faultPolicy elevates to alwaysVeto
```

```typescript
// packages/lesson-engine/src/critical-faults.ts
export type CriticalFault =
  | 'stall_warning_prolonged'    // horn/buffet > 3 s in circuit (below 1500 ft AGL) without recovery attempt
  | 'secondary_stall'            // second stall warning within 5 s of recovery
  | 'runway_excursion'           // gear outside runway polygon while &lt; 5 kt or during rollout
  | 'airspace_bust'              // enter YPPH protected polygon without lesson clearance flag
  | 'terrain_collision'          // ground/obstacle impact → soft freeze
  | 'hard_landing'               // touchdown sink rate &gt; limit (default 400 fpm)
  | 'nosewheel_first'            // nose gear compression before mains (if modeled)
  | 'engine_out_no_glide'        // engine_out active &gt; 5 s without best-glide airspeed band attempt
  | 'fuel_starvation_neglect'    // fuel = 0 from preventable mismanagement in lesson that teaches fuel
  | 'loss_of_control_low'        // bank &gt; 60° or pitch extreme below 500 ft AGL unexpectedly
  | 'go_around_required_ignored'; // unstable below 200 ft with coach hard-flag &gt; 3 s, no GA
  ;

/** Default policy — single source of truth for implementers */
export type FaultSeverity = 'alwaysVeto' | 'lessonScoped' | 'scoreOnly';

export const CRITICAL_FAULT_DEFAULTS: Record<CriticalFault, FaultSeverity> = {
  terrain_collision: 'alwaysVeto',
  airspace_bust: 'alwaysVeto',
  loss_of_control_low: 'alwaysVeto',
  engine_out_no_glide: 'alwaysVeto',       // only emitted when engine_out is active
  stall_warning_prolonged: 'lessonScoped', // veto on M2-PROF / circuit PROFs when enabled
  secondary_stall: 'lessonScoped',
  runway_excursion: 'lessonScoped',
  hard_landing: 'lessonScoped',
  nosewheel_first: 'lessonScoped',
  go_around_required_ignored: 'lessonScoped',
  fuel_starvation_neglect: 'lessonScoped',
};

/** Score penalties when severity is scoreOnly or when major landing faults fail a non-PROF bronze lesson */
export const FAULT_SCORE_PENALTY: Partial<Record<CriticalFault, number>> = {
  hard_landing: 0.15,
  nosewheel_first: 0.12,
  runway_excursion: 0.20,
  stall_warning_prolonged: 0.10,
  secondary_stall: 0.15,
  go_around_required_ignored: 0.15,
  fuel_starvation_neglect: 0.20,
};
```

#### Always-veto set (global)

These **always** set `failedCritical` and fail PROF / capstone leg / lesson attempts when emitted (regardless of module):

| Code | Why always veto |
|------|-----------------|
| `terrain_collision` | Uncontrolled ground/obstacle impact |
| `airspace_bust` | YPPH (or protected) entry without clearance flag |
| `loss_of_control_low` | Extreme attitude below 500 ft AGL |
| `engine_out_no_glide` | No best-glide attempt after engine failure (only when failure active) |

#### Lesson-scoped elevations (default overrides)

When a lesson lists a code below, treat it as **`alwaysVeto` for that lesson/PROF only**. Elsewhere those codes use **`scoreOnly`** (penalty table) unless the lesson YAML sets `faultPolicy`.

| Context | Elevated to veto (in addition to global alwaysVeto) |
|---------|-----------------------------------------------------|
| M0 lessons / M0-PROF | None beyond global (rare in ground school; `terrain_collision` if freezes into ground) |
| M1 lessons / M1-PROF | None beyond global |
| M2-L02–L04, M2-PROF | `secondary_stall`; `stall_warning_prolonged` only if no recovery input for full window |
| M3-L01, M3-L04–L05, **M3-PROF** | `runway_excursion`, `hard_landing`, `nosewheel_first` |
| M4-L01, M4-L04, **M4-PROF** | `runway_excursion`, `hard_landing`, `nosewheel_first`, `go_around_required_ignored` |
| M5-L04, M5-PROF | (global `airspace_bust` already covers) |
| M6 / M6-PROF | (global airspace only) |
| M7 / M7-PROF | (global; weather soft-fail prefers score) |
| M8-L06, scenarios with engine_out, **M8-PROF** | `engine_out_no_glide` (global); `fuel_starvation_neglect` if fuel lesson bank |
| **M9 each leg** | **Global alwaysVeto only** — landing quality faults (`hard_landing`, `nosewheel_first`, `runway_excursion`) are **scoreOnly** on capstone so one firm landing does not wipe a multi-leg mission; leg score still drops via penalties |

YAML example:

```yaml
# In a lesson definition
faultPolicy:
  hard_landing: alwaysVeto      # elevate
  nosewheel_first: alwaysVeto
  # omitted codes → CRITICAL_FAULT_DEFAULTS
```

#### PROF pass rule (canonical)

```
PROF pass ⇔ score ≥ 85% AND failedCritical === false
// i.e. no effective alwaysVeto fault under that PROF's faultPolicy ∪ global defaults
```

| PROF | Veto set (= global alwaysVeto ∪ elevations) |
|------|-----------------------------------------------|
| M0-PROF | global only |
| M1-PROF | global only |
| M2-PROF | global + `secondary_stall` + unrecovered `stall_warning_prolonged` |
| M3-PROF | global + `runway_excursion` + `hard_landing` + `nosewheel_first` |
| M4-PROF | global + excursion + hard_landing + nosewheel_first + `go_around_required_ignored` |
| M5-PROF | global only (keyword misses are score, not faults) |
| M6-PROF | global only |
| M7-PROF | global only |
| M8-PROF | global (+ `fuel_starvation_neglect` if scenario includes fuel) |
| M9 (per leg) | **global only** — see composite rule below |

`LessonTickResult.failedCritical` is true iff any **effective alwaysVeto** fault fired this attempt. `getCriticalFaults()` returns all emitted codes (including scoreOnly) for debrief.

### Assist & coach verbosity schedule

**`stabilityAssist` (0..1):** blends rate damping on roll/pitch (and light yaw damping), **not** an autopilot altitude hold. Math intent: `M_assist = −k(a) * ω_body` with `k` scaled by assist level; does **not** command attitude springs that fight intentional maneuvering above a stick deadband.

| Context | Max stabilityAssist | Coach verbosity default |
|---------|---------------------|-------------------------|
| M0 demos | 0.5 (demo only) | full |
| M1-L01–L04 practice | **0.25** | full → step down |
| M1-L05–L06 | 0.15 | standard |
| **M1-PROF / any PROF** | **0** | silent or minimal |
| M2 practice | 0.1 | standard |
| M3–M4 circuits | **0** (optional yaw-only ≤0.1 if playtest needs) | standard → minimal |
| M5–M9 | 0 | minimal |
| Sandbox | **Player-controlled** 0–0.5 | player |
| Silver challenge | 0 | minimal |
| Gold challenge | 0 | silent |

**Verbosity step-down:** after **N = 2** consecutive successful drills at current level, drop one step (`full→standard→minimal→silent`). **Reset +1 step** (toward full) after **2 consecutive failures** or CriticalFault. Player may override in settings (capped during PROF).

**Challenge vs assists:** Bronze uses table above; Silver/Gold force assist 0.

### Campaign arc overview

```mermaid
flowchart TD
  M0[M0 Ground School Lite] --> M1[M1 Basic Maneuvers]
  M1 --> M2[M2 Slow Flight and Stalls]
  M2 --> M3[M3 Takeoff and Circuits]
  M3 --> M4[M4 Go-Around and Crosswind]
  M4 --> ThinShip[Thin v1 ship cut]
  ThinShip --> M5[M5 Radio Procedures]
  M5 --> M6[M6 Navigation Pilotage]
  M6 --> M7[M7 Weather Decision Making]
  M7 --> M8[M8 Abnormalities and Emergencies]
  M8 --> M9[M9 Capstone Rottnest]
  M1 -.-> SB1[Sandbox: Practice Area]
  M3 -.-> SB2[Sandbox: YPJT Circuits]
  M6 -.-> SB3[Sandbox: Perth Coastal]
  M9 -.-> SB4[Sandbox: Full Region]
```

---

### Module 0 — Ground School Lite

**Theme:** Axes, controls, instruments, checklist culture. Hangar / cold-and-dark tour + freeze-flight demos.

| Lesson | ID | Objectives | Est. |
|--------|-----|------------|------|
| Welcome & safety framing | M0-L01 | Accept disclaimer; identify yoke, rudder, throttle; state this is a game | 10 min |
| Axes of flight | M0-L02 | Identify pitch/roll/yaw; map controls on animated model | 12 min |
| Primary controls in motion | M0-L03 | From stable demo flight, input each axis and observe attitude change | 15 min |
| Instruments: six-pack intro | M0-L04 | Map AI, altimeter, ASI, VSI, HI, turn coordinator to quantities | 15 min |
| Checklist culture | M0-L05 | Complete before-start and run-up with coach; do–verify | 12 min |
| Module proficiency | **M0-PROF** | Combined quiz + short control demo without coach labels | 10 min |

**Prerequisites:** None for M0-L01; sequential within module.

**Mastery:**

| Lesson | Criteria |
|--------|----------|
| M0-L01 | Disclaimer accepted; 3/3 control hotspots identified |
| M0-L02 | Label 3 axes on **5/5** quiz prompts |
| M0-L03 | Demonstrate pitch up/down, roll L/R, yaw L/R each ≥2 s within prompt window; no CriticalFault |
| M0-L04 | Instrument → quantity **8/10** within 3 s each |
| M0-L05 | Run-up checklist ≤1 coach correction; order valid |
| **M0-PROF** | Axes 5/5 + instruments ≥8/10 + control demo pass; score ≥85%; `failedCritical === false` (global alwaysVeto only) | Unlocks all M0 complete |

**Sandbox unlock:** Static ramp / hangar only (no free flight).

**Enter M1:** M0 all lessons mastered **or** M0-PROF pass.

---

### Module 1 — Straight & Level, Climbs, Descents, Turns

**Theme:** Basic attitudes and performance. Practice area N/E of YPJT.

| Lesson | ID | Objectives | Est. |
|--------|-----|------------|------|
| Straight & level intro | M1-L01 | Hold wings level and constant altitude | 15 min |
| Trim & power for level | M1-L02 | Trim pressure off; power for target airspeed | 15 min |
| Climbs | M1-L03 | Climb attitude; airspeed; level-off | 15 min |
| Descents | M1-L04 | Descent; level-off without ballooning | 15 min |
| Medium turns | M1-L05 | 30° bank coordinated; rollout ±10° | 18 min |
| Combined maneuvers | M1-L06 | Climbing/descending turns; box pattern | 20 min |
| Module proficiency | M1-PROF | Combined check, assist 0, minimal coach | 12 min |

**Mastery criteria:**

| Drill | Criteria (default / adaptive range) |
|-------|-------------------------------------|
| Hold altitude S&L | **±100 ft for 60 s**; bank ±5°; heading ±15° (easy ±150 ft / 45 s; hard ±50 ft / 90 s) |
| Airspeed in level | Target ±10 kt for 45 s after trim |
| Climb to altitude | Capture ±100 ft; climb ASI ±10 kt of Vy |
| Level-off | Within 10 s of capture, VSI ±150 fpm |
| Medium turn 180° | Bank 25–35°; rollout ±10°; altitude ±100 ft; slip ball in limits |

**Coach copy (default, SME-editable):** Prefer **“Set attitude, then adjust power; trim off pressure”** over absolute “pitch for altitude / power for airspeed” until EN-AU SME sign-off (Open Question remains for final mantra). Strings live in `packages/content/i18n/coach-en-AU.yaml`.

**Sandbox unlock:** `SB-practice-area` — calm, no failures.

**M2 readiness gate (pedagogy):** Unlock M2 if (a) M1 complete, **or** (b) M1-PROF ≥85%, **or** (c) optional **≥15 min** logged in `SB-practice-area` after M1-L04 with no CriticalFault (confidence hours). Players who fail M2-L01 twice are offered sandbox practice CTA.

---

### Module 2 — Slow Flight & Stalls

**Theme:** Recognition and recovery. **Requires minimal audio + visual stall cues** (horn tone and/or flashing HUD horn icon if autoplay blocked).

| Lesson | ID | Objectives | Est. |
|--------|-----|------------|------|
| Slow flight intro | M2-L01 | Altitude/heading at approach+margin; mushy controls | 18 min |
| Stall recognition | M2-L02 | Buffet, horn, high nose, decaying ASI; recover on first indication | 15 min |
| Power-off stall recovery | M2-L03 | Reduce AoA, power as appropriate, wings level, min altitude loss | 18 min |
| Power-on stall awareness | M2-L04 | Recognize departure; recover promptly | 15 min |
| Module proficiency | M2-PROF | Slow flight + one recovery each type | 15 min |

**Mastery:**

| Drill | Criteria |
|-------|----------|
| Slow flight | Alt ±100 ft, hdg ±15°, ASI in band **45 s**, stall warning ≤2 s continuous |
| Stall recovery | Break AoA within **1.5 s** of horn **or** buffet **or** HUD horn flash; wings level 3 s; altitude loss **&lt;300 ft** (easy 400; hard 200) |
| No secondary stall | ASI/AoA stable 5 s after recovery |

**Pedagogy:** First stalls ≥3000 ft AGL. Fail → soft freeze + debrief + replay from −10 s. Visual buffet (camera micro-shake optional, disable for comfort) + **audio horn** + **HUD icon** so muted browsers still teach.

**Sandbox:** Stall training altitude block; no random failures.

---

### Module 3 — Takeoff & Landing Pattern (Circuit)

**Theme:** Circuit: upwind, crosswind, downwind, base, final. Calm wind, wide pattern first.

#### YPJT circuit content defaults (`packages/world/airports/ypjt.json`)

| Parameter | v1 default | Notes |
|-----------|------------|--------|
| Primary teaching runway | **06/24** (use **06** calm default) | Single primary for lessons; other runways optional scenery only |
| Circuit direction | **Left** | Document as training simplification if real ops vary by runway |
| Pattern altitude | **1000 ft AGL** | Downwind target MSL = field elev + 1000 |
| Downwind spacing | **Wide** M3-L02: ~1.0–1.2 NM abeam; tighten later | Ghost path encodes this |
| Runway length (sim) | ≥1200 m usable | May be **schematic** vs real charts if license/simplification requires (Open Q 10) |
| Field elevation | From world def (~time-invariant) | |

| Lesson | ID | Objectives | Est. |
|--------|-----|------------|------|
| Takeoff roll & rotate | M3-L01 | Centerline; Vr; climb attitude | 15 min |
| Crosswind & downwind legs | M3-L02 | Geometry; downwind altitude; spacing | 18 min |
| Base & final | M3-L03 | Energy; aimpoint; stable approach | 18 min |
| Roundout & flare | M3-L04 | Flare timing; touchdown zone | 20 min |
| Full circuits | M3-L05 | Three consecutive circuits | 25 min |
| Module proficiency | M3-PROF | Two clean circuits, assist 0 | 20 min |

**Circuit standards:**

| Element | Standard |
|---------|----------|
| Centerline TO | Mean lateral error **&lt;½ runway width**; no excursion |
| Rotate | Vr ±5 kt |
| Downwind altitude | Pattern altitude **±100 ft** |
| Final stable by 200 ft AGL | ASI approach band ±10 kt; on centerline ±½ width; VS not &gt; 800 fpm sustained |
| Touchdown | First **third** of runway; sink rate **&lt;300 fpm** at contact (hard_landing fault at 400); mains first |
| Consecutive | **3** circuits with **≥2** full rubric pass for M3-L05 |

**Sandbox unlock:** `SB-ypjt-circuits`.

---

### Module 4 — Go-Arounds & Crosswind Landings

| Lesson | ID | Objectives | Est. |
|--------|-----|------------|------|
| Go-around decision | M4-L01 | GA from unstable final; power/pitch/flaps schedule | 15 min |
| Bounced landing recovery | M4-L02 | Recognize bounce; GA vs recover | 15 min |
| Crosswind theory & crab | M4-L03 | Crab; wing-low/rudder intro | 18 min |
| Crosswind circuits | M4-L04 | 5–8 kt crosswind; centerline | 20 min |
| Module proficiency | M4-PROF | One GA + one crosswind landing | 15 min |

**Mastery (quantified):**

| Drill | Criteria |
|-------|----------|
| Go-around initiate | Within **2.0 s** of unstable hard-flag **or** player GA input before 50 ft AGL when flagged |
| GA climb | Pitch to climb attitude; ASI ≥ Vy−10 within 5 s; **no** stall warning; positive ROC within 3 s |
| Flaps schedule | Retract per checklist windows (e.g. positive climb → flaps 20→10→0) with ≤1 missed step |
| Bounce recovery | If bounce &gt; 3 ft AGL equivalent, either stabilize in 2 s or GA; no nosewheel_first |
| Crosswind touchdown lateral | Gear centerline error **≤ ½ runway width** at contact; track within **±5°** of runway hdg within 2 s after contact |
| Crosswind crab/de-crab | Demonstrated crab on final (track≈runway) **or** wing-low; coach accepts either technique band |
| M4-PROF | One GA + one landing meeting above; score ≥85%; `failedCritical === false` (global + excursion/hard_landing/nosewheel_first/go_around_required_ignored) |

**Weather:** first steady wind; VMC; no low cloud.

---

### Module 5 — Radio Procedures (Simplified) *(full campaign)*

**Theme:** Simplified CTAF/ATC scripts; labeled **“training radio — not real-world certification.”**

| Lesson | ID | Objectives | Est. | Required? |
|--------|-----|------------|------|-----------|
| Radio mindset | M5-L01 | Who / where / what; listen first | 12 min | Yes |
| CTAF circuit calls | M5-L02 | Downwind / base / final at right points | 18 min | Yes |
| Taxi & hold short | M5-L03 | Scripted taxi; hold short | 15 min | Yes |
| YPPH awareness | M5-L04 | Controlled airspace concept; no bust | 15 min | Yes |
| Radio failure / light signals | M5-L05 | SAFE circuit / land; light signals **optional stretch** | 12 min | **Optional** if playtest drop-off |
| Module proficiency | M5-PROF | Full circuit calls ≥80% rubric | 18 min | Yes |

**Scoring rubric:**

| Component | Weight | Pass detail |
|-----------|--------|-------------|
| Timing | 40% | Downwind call within **±5 s** of abeam numbers; base call within **±5 s** of base turn start; final call within **±5 s** of **1.0 NM** final or 500 ft AGL (whichever first) |
| Keywords | 40% | Must include callsign + location + intention tokens from script set |
| Order / brevity | 20% | Correct chip order in phrase builder; free-text later optional |

**M5-PROF:** weighted score ≥80%; no `airspace_bust`; ≤1 missed required call.

**UI:** PTT; phrase builder chips first.

---

### Module 6 — Navigation: Pilotage *(full campaign)*

| Lesson | ID | Objectives | Est. |
|--------|-----|------------|------|
| Chart & heading basics | M6-L01 | Heading bug; landmark pick; track made good | 15 min |
| Metro pilotage | M6-L02 | YPJT → river / freeway / CBD cues | 20 min |
| Coastal run | M6-L03 | Coastline; Fremantle-ish harbor cue | 20 min |
| Rottnest inbound | M6-L04 | Island acquisition; YRTI entry conceptual | 20 min |
| Diversion decision | M6-L05 | Divert to coast for weather/fuel/comfort | 15 min |
| Module proficiency | M6-PROF | Assigned route checkpoint hits | 25 min |

**Mastery:**

| Element | Criteria |
|---------|----------|
| Checkpoint cross | Lateral **±1.0 NM** (easy 1.5; hard 0.5); altitude cruise band **±150 ft** |
| M6-L02 | ≥3 of 4 metro checkpoints |
| M6-L03 | Coast track: remain within **2 NM** of coastline polyline for 80% of leg |
| M6-L04 | Island visual call within 5 NM; enter YRTI pattern entry cylinder |
| M6-L05 | Correct diversion decision on scenario branch (≥1 forced divert scenario) |
| M6-PROF | All assigned checkpoints + altitude band; no airspace_bust; score ≥85% |

**GPS/moving map:** **hidden** for M6 (K-product); post-campaign optional.

**Sandbox unlock:** `SB-perth-coastal`.

---

### Module 7 — Weather Decision-Making *(full campaign)*

| Lesson | ID | Objectives | Est. |
|--------|-----|------------|------|
| Wind & weather brief | M7-L01 | Read simplified METAR-like brief; set minima | 12 min |
| Crosswind limits | M7-L02 | Go/no-go; fly near limit if go | 18 min |
| Reduced visibility | M7-L03 | Control; early turnback | 15 min |
| Cloud base / ceiling | M7-L04 | Stay clear; divert | 15 min |
| Turbulence & gradient | M7-L05 | Attitude flying; approach adjust | 18 min |
| Module proficiency | M7-PROF | Accept/reject + fly safe plan | 20 min |

**Personal minima defaults (teaching only, not legal):** crosswind 8 kt → 12 kt after M4 mastery; vis 5 km; ceiling 1500 ft AGL.

**Mastery / scenario scoring:**

| Lesson | Pass rule |
|--------|-----------|
| M7-L01 | Correctly read 4/5 brief fields; set minima within allowed bands |
| M7-L02 | **No-go** when crosswind &gt; personal max (scenario A); **Go** when within limits (B); if Go, landing meets M4 lateral standard |
| M7-L03 | Turn back within **60 s** of vis &lt; minima **or** maintain control and land at alternate; no terrain_collision |
| M7-L04 | Never enter cloud volume &gt; 2 s; divert or descend clear |
| M7-L05 | Altitude ±150 ft for 45 s in light turb; stable final criteria relaxed bank ±10° |
| M7-PROF | 2 scenarios: one must-reject (reject = pass), one accept-and-fly composite ≥75%, `failedCritical === false` (global alwaysVeto only) |

---

### Module 8 — Abnormalities & Emergencies *(full campaign)*

**Theme:** Diagnose → checklist → decide → fly. First exposures announced in brief.

| Lesson | ID | Objectives | Est. |
|--------|-----|------------|------|
| Engine roughness / carb ice | M8-L01 | Recognize; carb heat mental model | 15 min |
| Partial power loss | M8-L02 | Fly aircraft; field selection intro | 18 min |
| Electrical failure | M8-L03 | Partial panel priority flying | 15 min |
| Flap malfunction | M8-L04 | Stuck/asymmetric approach adjust | 15 min |
| Radio failure in circuit | M8-L05 | Integrate M5 under pressure | 12 min |
| Forced landing practice | M8-L06 | Engine-out to field; best glide | 20 min |
| Module proficiency | M8-PROF | Random scripted scenario from bank | 18 min |

**Mastery:**

| Lesson | Criteria |
|--------|----------|
| M8-L01 | Apply carb heat within **10 s** of roughness cue; maintain altitude ±150 ft or controlled descent; checklist ≥80% items |
| M8-L02 | Pitch for best glide or partial-power band within 5 s; declare field within 30 s (UI mark); no loss_of_control_low |
| M8-L03 | Maintain wings level S&L ±150 ft / ±20° hdg using remaining instruments for 60 s |
| M8-L04 | Approach ASI band for config; touchdown first half runway; no hard_landing |
| M8-L05 | Complete circuit to land; radio_fail acknowledged; no airspace_bust |
| **M8-L06 forced landing** | Within **5 s** of engine_out: ASI in best-glide band (±10 kt); attempt field (selected polygon); **field made** = gear in field polygon with sink &lt; 400 fpm **or** soft freeze within 200 m of aiming point with controlled attitude; `engine_out_no_glide` is veto |
| M8-PROF | One random bank scenario; checklist + control composite ≥80%; `failedCritical === false` (global + fuel scenario elevations) |

---

### Module 9 — Capstone *(full campaign)*

**Mission ID:** `M9-L01-CAPSTONE` — “Island Run”  
**Duration:** 25–40 min; **mid-save** after each leg.

#### Legs (independently scored; continue-on-fail for non-critical)

| Leg | ID | Goal | Weight | Continue if fail? |
|-----|-----|------|--------|-------------------|
| Plan & depart | M9-LEG-1 | Route brief + departure radio script + takeoff | 15% | Yes (restart leg) |
| Coastal cruise | M9-LEG-2 | Checkpoints + altitude/heading discipline | 25% | Yes |
| YRTI circuit | M9-LEG-3 | Entry + landing/TNG to M3/M4 standard light wind | 25% | Yes |
| Return weather | M9-LEG-4 | Mixed weather decisions + control | 20% | Yes |
| Optional glitch | M9-LEG-5 | Moderate system fault handling | 15% | Yes; can disable in settings for first clear |

**Composite mastery:** sum(weight × legScore) ≥ **75%** **and** zero **global alwaysVeto** faults on any leg — exactly the set `{ terrain_collision, airspace_bust, engine_out_no_glide, loss_of_control_low }` per `CRITICAL_FAULT_DEFAULTS`. Capstone does **not** elevate `hard_landing` / `nosewheel_first` / `runway_excursion` to veto; those apply **scoreOnly** penalties to the leg (see CriticalFault taxonomy). Optional glitch leg may emit `engine_out_no_glide` as alwaysVeto if engine-out is scripted.

**Adaptive coaching mid-capstone:** if leg score &lt; 50%, offer **coach bump one verbosity step** for next leg (not PROF-silent). Non-critical leg fail → debrief → retry leg without full mission reset (mid-save).

**Unlock:** `SB-full-region` + challenge variants.

---

### Mastery without boredom systems

| System | Behavior |
|--------|----------|
| **Adaptive difficulty** | Widen/narrow tolerances; target ~70% first-try drill pass |
| **Coach verbosity** | Schedule above |
| **Challenge variants** | Bronze / Silver (+wind) / Gold (tight + radio where applicable) |
| **Proficiency skip** | `M{n}-PROF` ≥85% **and** `failedCritical === false` (global alwaysVeto ∪ that PROF’s elevations — see taxonomy table) |
| **Spaced recap** | 3-min recap if away &gt;7 days |
| **Drill playlist** | Free practice of mastered drills |

### Coach / instructor AI (v1 scope)

Rule-based (no LLM required for scoring):

```typescript
interface CoachCue {
  id: string;
  priority: number;
  channel: 'text' | 'highlight' | 'arrow' | 'ghostPath' | 'audio' | 'hudIcon';
  message?: string; // ≤120 chars
  targetNodeId?: string;
  ttlMs: number;
  suppressIfMasteryAbove?: number;
}

interface LessonEvaluator {
  onTick(state: SimSnapshot, dt: number): EvaluatorEvent[];
  onEvent(event: SimEvent): EvaluatorEvent[];
  getMastery(): MasteryReport;
  getCriticalFaults(): CriticalFault[];
}
```

---

### Phase 0 product path (campaign hub behavior)

| Build stage | Hub behavior |
|-------------|--------------|
| After PR-14 (vertical slice) | **Dev / smoke path:** “Lesson Lab” entry runs `M1-L01` with `prerequisites: []` override flag `content.allowDevLessons`. Campaign map shows M0–M1 **locked gray** except Lab. Not a fake “you completed M0.” |
| After PR-17 (M0 content) | **Default new player:** M0-L01 only unlocked; normal gates. `M1-L01` prerequisites enforce M0. |
| CI | Always run M1-L01 as smoke scenario with dev override in headless/eval tests |

---

## B. Simulation Model

### Flight dynamics approach (recommended)

**Tier: Mid-fidelity coefficient-based 6-DOF** rigid body:

- States: ENU position (m), orientation (quaternion), body linear/angular velocity.
- Forces/moments from α, β, q̄, controls, flaps, ground effect.
- Prop thrust vs RPM/velocity; engine RPM inertia.
- Gear: spring-damper + friction; nosewheel steer; brakes.
- `stabilityAssist`: rate damping only (see Assist schedule).

#### Data provenance (v0 tables)

| Parameter set | Provenance | Notes |
|---------------|------------|-------|
| Mass, wing area, span, MAC | Public C172-class approximate POH/type data (generic trainer class, not a serial) | Document numbers + sources in `packages/sim-core/aircraft/c172-trainer/SOURCES.md` |
| Vs0, Vs1, Vy, Vx, Vne, Vfe | Hand-fit to published typical training values | Acceptance tests pin bands |
| Cl(α), Cd(α), Cm(α), flap deltas | Start from **open airfoil / generic GA wing** curves; scale to hit stall α ~14–18° clean and Vs targets | Not CFD validation |
| Control derivatives | Hand-tuned for “crisp but not fighter” roll/pitch rates | SME / playtest feel |
| Prop/thrust curve | Simple momentum/actuator disk lite fit to static thrust & cruise power | Match level-flight power settings ~55–75% |
| Inertia tensor | Estimated from mass distribution of light single | Order-of-magnitude OK |
| Ground effect | Exponential decay with b/h; tune so float in flare is present but not hovercraft | **High risk for bad habits — acceptance suite** |

**Tuning ownership:** engineering self-tune against acceptance suite Phase 0–2; **SME feel pass** before thin v1 public. No claim of flight-test identity with a real 172.

#### Flight model acceptance suite

Run in CI (`tests/sim-core/acceptance/`) + golden tapes under `tests/sim-core/tapes/`.

| ID | Test | Pass criteria (v0 bands) |
|----|------|---------------------------|
| A1 | Trim S&L | At 3000 ft, 65–75% power equivalent, exists trim+pitch input holding ASI 90–110 kt, VS ±50 fpm for 30 s sim |
| A2 | Stall break | From idle deceleration wings level: stall warning then break; stick full forward reduces α within 1 s; recovery possible without opposite aileron spin model |
| A3 | Idle descent | Clean idle, best-glide pitch: descent rate order **500–900 fpm** band (tune document if shifted) |
| A4 | Takeoff roll | Sea-level ISA, no wind: lift-off distance order **250–500 m** (order-of-magnitude, not POH certification) |
| A5 | Climb | Vy attitude after TO: ROC positive **&gt;500 fpm** initial at MTOW-ish |
| A6 | Touchdown sink envelope | Stable 3° approach: achievable touchdown sink **100–300 fpm** with flare; without flare can exceed hard_landing threshold |
| A7 | Ground effect | Within ½ wingspan: reduced sink vs out-of-ground-effect same α (qualitative unit assert) |
| A8 | Stability assist | At assist 0.25, roll rate damps faster than assist 0 for stick-neutral after pulse; does not prevent 30° bank entry |

**Phase gates:** A1–A3, A8 before PR-14 merge; A2 visual/audio cue integration before M2; A4–A7 before M3 thin v1.

#### Core interface

```typescript
export interface FlightModelConfig {
  massKg: number;
  inertia: { ixx: number; iyy: number; izz: number; ixz: number };
  wingAreaM2: number;
  wingSpanM: number;
  macM: number;
  tables: AeroTables;
  prop: PropEngineConfig;
  gear: GearConfig;
  limits: { vne: number; vfe: number; va: number; vs0: number; vs1: number; vy: number; vx: number };
  stabilityAssistMax: number; // hardware clamp
}

export interface ControlInputs {
  pitch: number; roll: number; yaw: number;
  throttle: number;
  flaps: 0 | 10 | 20 | 30;
  brakes: number;
  carbHeat: boolean;
  mixture: number;
  stabilityAssist: number; // 0..1 requested
}

export interface SimSnapshot {
  t: number;
  pose: { p: Vec3; q: Quat }; // ENU meters
  vBody: Vec3;
  wBody: Vec3;
  alpha: number;
  beta: number;
  airspeedKts: number;
  groundSpeedKts: number;
  altitudeFt: number;
  aglFt: number;
  headingTrueDeg: number;
  bankDeg: number;
  pitchDeg: number;
  vsFpm: number;
  n1orRpm: number;
  stallWarning: boolean;
  buffetIntensity: number; // 0..1
  instruments: InstrumentBus;
  systems: SystemsBus;
  wind: WindSample;
  failures: ActiveFailure[];
}
```

### Atmosphere, wind, turbulence

(Unchanged in spirit; positions are ENU meters; alt in ft for pilot units.)

- M0–M2 calm; M4 light steady wind; M7 full variable; free flight player UI.
- Dryden-like filtered noise for turbulence intensity 0..1.

### Systems model

| System | v1 fidelity | Teaching use |
|--------|-------------|--------------|
| Engine | RPM, power curve, mixture simplified, roughness, carb ice accumulation | Failures, carb heat |
| Fuel | Quantity, burn rate | Endurance |
| Electrical | Battery/alternator + bus | Instrument loss |
| Pitot-static | Blockage flags | Advanced failure |
| Flaps | Detents, deploy time, jam | Config / malfunctions |
| Gear | Fixed | — |
| Radios | Com + PTT; fail mute | Radio lessons |
| Vacuum/AI | Fail flag | Partial panel |

### Failure injection framework

Same `FailureId` / `FailureDirector` as v0.1; ethics unchanged: no explosions; soft freeze.

---

## C. World & Graphics

### Geographic scope

| Tier | Coverage | Phase |
|------|----------|-------|
| T0 | Runway + gentle bubble ~4–8 km | 0 |
| T1 | YPJT + practice area | 1–2 (**thin v1**) |
| T2 | Perth metro + coast corridor (~35 km route) | 3 |
| T3 | Rottnest + full route | 4 |
| T4 | Night, denser landmarks | 5 |

**Clarify radii:** aircraft streams **high LOD within ~15–25 km**; corridor length YPJT–YRTI **~30–40 km**; low-LOD horizon shell **~40–50 km** from origin—not 60–80 km of high-detail tiles.

### Terrain strategy (recommended: custom tiles)

1. DEM → game tiles offline (`tools/terrain-pipeline`).
2. Stylized-real albedo preferred for pilotage readability.
3. Hand/semi-auto airport vectors for YPJT, simplified YRTI, schematic YPPH airspace.
4. Water planes + shore masks.
5. Chunked LOD + impostors.

### Art / asset pipeline (buy-vs-build)

| Phase | Policy | Quality bar |
|-------|--------|-------------|
| 0 | **Primitives** (box fuselage, strip runway) OK | Readable silhouette; 30 fps |
| 1 | **Paid or CC0** 172-class glTF kit; license review in `assets/LICENSES.md` | Recognizable high-wing trainer |
| 2 | Animate gear/flaps; improve runway markings | Circuits readable |
| 3 | Landmark **blockouts** first; hero only if pilotage fails playtest | Checkpoint findable |
| 4–5 | Polish liveries, YRTI, cockpit | Marketing screenshots |

**Rules (`assets/README` in PR-01):** no unlicensed marketplace scrapes; prefer kitbash; record attribution; glTF + open textures; git-lfs for binaries &gt;1 MB.

### Landmark priority list

(Unchanged P0–P3 table from v0.1 — YPJT, coast, Rottnest, river, CBD, YRTI, Kings Park, Fremantle, freeways, YPPH schematic.)

### Day/night, aircraft roadmap, cockpit disclosure, LOD

As v0.1; **WebGL2** path first; avoid heavy volumetrics on medium preset.

### Phase 3 terrain kill criteria (PR-26)

On reference mid-range laptop, medium preset, daylight, aircraft at 2000 ft AGL over metro tile set:

| Metric | Pass | Fail action |
|--------|------|-------------|
| Avg fps | ≥30 over 60 s flight | **Kill custom high-fid path** |
| 1% low fps | ≥20 | Reduce density / simplify |
| Draw calls | Budget documented; target &lt;2000 | Merge meshes / impostors |
| First coast leg download | ≤50 MB | More aggressive compression / fewer unique textures |
| `step()` p95 | &lt;8 ms | Profile; Worker spike before engine port |
| Load to controllable aircraft | &lt;25 s cold on broadband | Bundle split |

**Pre-decided fallbacks (in order):** (1) stylized low-vert corridor + stronger landmarks, drop ortho detail; (2) shrink playable corridor / ferry cutscenes between bubbles; (3) **Unity port decision record** per Open Q 8 — only if (1)(2) cannot hit pass metrics. PR-26 must attach written ADR (architecture decision record) on fail.

---

## D. Software Architecture

### Monorepo structure (recommended)

```
/Users/martin/Flight Learning Simulator/
├── package.json
├── pnpm-workspace.yaml
├── tsconfig.base.json
├── README.md
├── assets/
│   ├── README.md              # acquisition rules
│   ├── LICENSES.md
│   ├── aircraft/c172-trainer/
│   └── airports/
├── apps/
│   ├── web/                   # Vite + React + Babylon
│   └── desktop/               # Phase 5 Electron
├── packages/
│   ├── sim-core/
│   ├── lesson-engine/
│   ├── content/
│   ├── world/
│   ├── input/
│   ├── progress/
│   ├── audio/                 # minimal tones early; beds later
│   ├── ui-kit/                # React components
│   └── config/
├── tools/
│   ├── lesson-compiler/
│   ├── terrain-pipeline/
│   └── asset-check/
└── tests/
    ├── sim-core/
    │   ├── acceptance/
    │   └── tapes/             # golden input tapes
    └── lesson-engine/
```

### Stack defaults

| Layer | Choice |
|-------|--------|
| UI | **React 18** + **React Router** + lightweight store (Zustand or Context) |
| 3D | Babylon.js, **WebGL2** engine options default |
| Sim | `sim-core` main thread |
| Build | Vite; pnpm workspaces |
| Test | Vitest |

### Core loops

| Loop | Owner | Rate | Notes |
|------|-------|------|-------|
| Input | `input` | each sim tick | → ControlInputs |
| Simulation | `sim-core` | 50 Hz | main thread |
| Rendering | Babylon | rAF | interpolated snapshots |
| UI | React | event + 10–20 Hz | no direct SimWorld mutation |
| Lesson | `lesson-engine` | each tick | scores + CriticalFaults |
| Audio | `audio` | tick / events | **minimal required by M2** |

### Lesson content schema

YAML as v0.1; briefs markdown **must** render via **sanitizer** (e.g. `markdown-it` + `DOMPurify` or `rehype-sanitize` allowlist). **No raw HTML** in author guide except allowlisted tags (`p`, `ul`, `li`, `strong`, `em`, `h1–h3`, `code`). CI test: brief containing `<script>alert(1)</script>` does not execute / is stripped.

### Save / progress data model

```typescript
interface ProgressState {
  version: 1;
  player: {
    displayName: string;
    createdAt: string;
    lastPlayedAt: string;
    disclaimerAcceptedAt: string;
    disclaimerVersion: string;
    personalMinima: PersonalMinima;
  };
  campaign: {
    modules: Record<string, ModuleProgress>;
    lessons: Record<string, LessonProgress>;
    unlockedSandboxes: string[];
    flags: Record<string, boolean>;
    /** Mid-lesson / multi-leg resume */
    activeLessonAttempt: null | {
      lessonId: string;
      attemptId: string;
      phaseId: string;
      legId?: string;
      startedAt: string;
      seed: number;
      snapshotBlob?: string; // serialized spawn-equivalent + systems, size-capped
      scoresPartial: Record<string, number>;
    };
  };
  settings: UserSettings;
  stats: {
    totalFlightHoursSim: number;
    landings: number;
    goArounds: number;
    sandboxMinutes: number;
  };
  localFunnel?: FunnelEvent[]; // playtest export; capped ring
}

interface FunnelEvent {
  t: string;
  type: 'lesson_start' | 'lesson_complete' | 'lesson_fail' | 'survey';
  lessonId?: string;
  payload?: Record<string, string | number | boolean>;
}
```

**Durability UX:**

- Settings copy: progress is **local to this browser**; clearing site data / another device / private mode can lose it.
- **Export reminder** modal on each **module mastery** (dismissible; “don’t ask for 7 days”).
- Private mode / IDB unavailable: **memory fallback** + persistent banner “progress won’t save — export unavailable.”
- Capstone uses `activeLessonAttempt` per leg.

### Input map

As v0.1 (keyboard / gamepad table).

### Testing strategy

| Layer | What |
|-------|------|
| Unit | Aero signs, acceptance A1–A8, evaluators, CriticalFault detection |
| Content | YAML schema; markdown sanitizer XSS test |
| Golden | `tests/sim-core/tapes/*` replay drift bounds |
| Playtest | Protocol metrics + language checklist |
| Perf | Phase 3 kill criteria instrumentation |

### Feature flags

```typescript
export const flags = {
  weatherSystem: false,
  failuresRandom: false,
  regionPerthFull: false,
  rottnest: false,
  night: false,
  ttsCoach: false,
  electronShell: false,
  fullCampaign: false,       // M5–M9 content
  experimentalWebGPU: false, // opt-in only
  allowDevLessons: false,    // CI / Lab
};
```

---

## E. MVP vs Later Phases

| Phase | Deliverable | Exit criteria | Effort (see Team) |
|-------|-------------|---------------|-------------------|
| **0** Vertical slice | Disclaimer → flyable model → M1-L01 Lab → debrief → save; acceptance A1–A3 | Browser 30 fps medium; tests green | 4–7 wk |
| **1** M0+M1 | Full ground school + maneuvers; sandbox; aircraft kit | Beginners complete M1 in playtest | 4–6 wk |
| **2 Thin v1** | M2–M4; circuits; minimal audio; flare/crosswind | Landings calm wind; language review for public | 8–14 wk |
| **3** Perth | Spike + corridor if pass; else fallback ADR | Kill criteria pass or fallback chosen | 6–12 wk |
| **4 Full campaign** | M5–M9; weather; failures; Rottnest | Capstone completable | 10–16 wk |
| **5** Polish | A11y, audio beds, Electron, night | Optional store-ready | 4–8 wk |

### Vertical slice detail (Phase 0)

1. App shell + pause + settings (graphics, sensitivity).  
2. `sim-core` S&L + acceptance tests.  
3. Runway mesh + flat terrain.  
4. Lesson engine + M1-L01 in Lesson Lab.  
5. Debrief altitude trace.  
6. Disclaimer modal (versioned).  
7. Version banner (`appVersion` + short `contentHash`).

---

## F. Risks

| Risk | Severity | Mitigation |
|------|----------|------------|
| Pedagogy wrong habits (flare/ground effect/ASI chase) | **High** | Acceptance suite A6–A7; SME review; coach strings SME-editable |
| Motion sickness | **High** | FOV, bob off, fps floor, vignette, reduced motion |
| Scope / solo timeline fantasy | **High** | Thin v1 cut; effort table; art-external PRs marked |
| Web perf T2/T3 world | **High** | Budgets; kill criteria; fallback order |
| Flight model untuned | **High** | Provenance SOURCES.md; A1–A8 CI; Phase 2 gate |
| Radio inaccurate | **Medium** | Simplified labeling; SME |
| Legal / marketing overclaim | **Medium** | Product Language Policy; review before public URL |
| Stall content without audio | **Medium** | PR-20a minimal audio; HUD horn fallback |
| Asset licensing | **Medium** | LICENSES.md; acquisition workflow before PR-26 |
| Progress data loss | **Medium** | Export reminders; private-mode banner |
| XSS via markdown briefs | **Low–Med** | Sanitized renderer + CI test |
| LLM coach misuse later | **Low–Med** | Deterministic evaluators |

---

## API / Interface Changes

Greenfield surfaces:

### `sim-core`

```typescript
export function createSimWorld(config: WorldConfig): SimWorld;
export function step(world: SimWorld, input: ControlInputs, dt: number): SimSnapshot;
export function reset(world: SimWorld, spawn: SpawnConfig): void;
export function applyFailure(world: SimWorld, failure: FailureSpec): void;
```

### `lesson-engine`

```typescript
export function loadLesson(def: LessonDefinition): LessonRuntime;
export function tickLesson(rt: LessonRuntime, snap: SimSnapshot, dt: number): LessonTickResult;
export interface LessonTickResult {
  cues: CoachCue[];
  phase: string;
  scoreEvents: ScoreEvent[];
  completed: boolean;
  failedCritical: boolean;
  criticalFaults: CriticalFault[];
  mastery: MasteryReport | null;
}
```

### `progress`

```typescript
export function loadProgress(): Promise<ProgressState>;
export function saveProgress(state: ProgressState): Promise<void>;
export function exportProgress(state: ProgressState): Blob;
export function importProgress(data: unknown): ProgressState; // untrusted; schema validate
```

### UI routes (React Router)

| Route | Purpose |
|-------|---------|
| `/` | Main menu (`appVersion` footer) |
| `/campaign` | Module list (respects `fullCampaign` flag) |
| `/lab/:id` | Dev lesson unlock (if `allowDevLessons`) |
| `/lesson/:id` | Campaign lesson |
| `/sandbox/:id` | Free flight |
| `/settings` | Graphics, controls, minima, export |
| `/debrief/:attemptId` | Last attempt |

---

## Data Model Changes

Versioned progress schema `version: 1` with `activeLessonAttempt`, `disclaimerVersion`, `localFunnel`. Migrations pure additive.

Import of progress/content treated as **untrusted** (schema validate; no script fields).

---

## Alternatives Considered

### 1. Platform: Unity / Unreal vs web

(As v0.1 — web recommended; Phase 3 kill criteria may force reassess.)

### 2. Rendering: Three.js vs Babylon.js

Babylon recommended.

### 3. Flight model: Arcade vs study-level vs mid-fidelity; write vs port

| Option | Pros | Cons |
|--------|------|------|
| Arcade | Fast | Wrong habits |
| Port open FM (e.g. JS clones / WASM) | Reuse | License, impedance match, debugging |
| Full study | Accuracy | Cost |
| **Custom mid-fidelity (recommended)** | Controllable teaching behavior; testable | Must own tuning + provenance |

**Reject port-first** unless a clear MIT/Apache GA trainer model matches our ENU API within a spike week; still run acceptance suite.

### 4. Curriculum: sandbox-first vs gated

Gated + early sandbox unlocks.

### 5. Accounts

Defer.

### 6. Terrain stack

| Option | Pros | Cons | Verdict |
|--------|------|------|---------|
| **Custom DEM tiles** | Size control, offline, no third-party runtime ToS | Pipeline work | **Recommended** |
| CesiumJS / ion / Google photorealistic | Instant geo | Cost, ToS, download, overkill, Web perf | Reject for v1 core |
| Heightmap-only bubble expansion | Simple | Weak pilotage beyond airport | Acceptable **fallback** if PR-26 fails |
| Buy airport scenery pack | Visual speed | License, format conversion | Optional for YPJT mesh only |
| Godot web export whole game | One engine | Weaker TS lesson toolchain fit | Reject for now |
| 2.5D early slice | Fastest pedagogy test | Throws away 3D investment | Optional throwaway prototype only, not mainline |

### 7. UI: Solid vs React

Solid is smaller/faster; **React** wins on hiring and ecosystem for this solo/small-team web app (K11).

---

## Security & Privacy Considerations

| Topic | Approach |
|-------|----------|
| Accounts | None v1 |
| Progress | Local IDB; export user-initiated; durability warnings |
| Analytics | Off by default |
| XSS | No eval of YAML; **sanitize markdown**; untrusted import |
| Mods | No arbitrary scripts in content |
| Disclaimers | Versioned acceptance |
| Geodata | License pin before redistribution |
| Children | No gore; store rating later |

---

## Observability

| Signal | Implementation |
|--------|----------------|
| Perf overlay | fps, sim ms, draw calls (debug) |
| Funnel | `localFunnel` events; export in debug report |
| Evaluator debug | Tolerances + CriticalFault list |
| Debug report | JSON: `appVersion`, `contentHash`, flags, last errors, funnel slice, user agent |
| Menu | Footer shows `appVersion` · `contentHash` short |
| Golden tapes | `tests/sim-core/tapes/` in-repo |
| Playtest builds | Unique URL per build; version banner mandatory |

---

## Rollout Plan

| Stage | Action |
|-------|--------|
| Internal | Phase 0–1 dogfood |
| Closed playtest | Language checklist + protocol metrics; 5–15 people |
| Thin v1 public Early Access | After Phase 2 + marketing language pass |
| Full campaign | After Phase 3 pass + Phase 4 |
| Rollback | Prior static artifact; flags off |
| Electron | Phase 5 |

---

## Open Questions

1. Display name / trademark strategy for aircraft and product.  
2. Final EN-AU radio phraseology strictness and TTS accent.  
3. Yoke vs stick cockpit visualization preference.  
4. Confirm carbureted default vs fuel-injected (carb ice lesson).  
5. Night in core vs post-game only.  
6. Commercial model (free / paid / cosmetics).  
7. SME cadence for curriculum sign-off.  
8. **If Phase 3 kill criteria fail after fallbacks (1)(2):** Unity budget vs permanent stylized world? (ADR required.)  
9. Languages beyond EN-AU.  
10. Real vs schematic airport diagram fidelity / chart license.  
11. Post-campaign GPS map yes/no.  
12. Age rating and crash tone.  
13. Final pitch/power coach mantra after SME.  
14. **Electric second type:** after thin v1, whether demand / partners justify an optional electric learner unlock (see Future consideration: electric learner aircraft). Default remains “not until gates met.”

---

## References

- CASA / RA-Aus skill categories for *topic mapping* only.  
- Official aerodrome data sources for authoring (no proprietary plate redistribution).  
- DEM license candidates pinned at PR-26.  
- Babylon.js WebGL2 docs.  
- Dryden turbulence (simplified).  
- Mastery learning / progressive disclosure instructional design.

---

## PR Plan

Each PR: independently reviewable; sizes **S/M/L**. Parallel tracks after PR-01: **Track A sim**, **Track B content tooling**, **Track C web shell**.

### Parallelization guide

```
PR-01
├── Track A: 02 → 03 → 04 (L) → 05 → …
├── Track B: 12 → 13
└── Track C: 06, 10 → 11; 07 after 04+06
Merge Phase 0 at PR-14–16 + version banner
```

### PR-01 — Monorepo scaffold — **S**

- **Title:** `chore: initialize pnpm monorepo with apps/web and base packages`
- **Files:** root workspace, Vite+React stub, `assets/README.md`, ESLint, CI, README
- **Dependencies:** none
- **Description:** Hello world React page; asset acquisition rules stub.

### PR-02 — Shared config & geo — **S**

- **Title:** `feat(config): constants, flags, geo origin helpers, units`
- **Files:** `packages/config/**` (incl. ENU/NM/ft, flags with WebGPU false)
- **Dependencies:** PR-01

### PR-03 — Sim math & ISA — **M**

- **Title:** `feat(sim-core): vectors, quaternions, integrators, ISA atmosphere`
- **Files:** `packages/sim-core/src/math/**`, atmosphere
- **Dependencies:** PR-02

### PR-04 — Flight model v0 + acceptance — **L**

- **Title:** `feat(sim-core): c172-trainer 6DOF model, SOURCES, acceptance A1–A8 core`
- **Files:** flight-model, aircraft config, `SOURCES.md`, `tests/sim-core/acceptance/**`, initial tapes
- **Dependencies:** PR-03
- **Description:** Flyable S&L; stall sign tests; document table provenance. Split follow-up only if review requires (A4–A7 may land as PR-04b **M** before M3).

### PR-05 — Systems bus stub — **M**

- **Title:** `feat(sim-core): engine, fuel, flaps, electrical stubs`
- **Dependencies:** PR-04

### PR-06 — Input package — **S** (parallel)

- **Title:** `feat(input): keyboard and gamepad action mapping`
- **Dependencies:** PR-01

### PR-07 — Babylon scene bootstrap — **M**

- **Title:** `feat(web): Babylon WebGL2 engine, chase camera, debug ground`
- **Dependencies:** PR-04, PR-06

### PR-08 — Phase 0 runway bubble — **M**

- **Title:** `feat(world): YPJT-lite runway bubble, ENU spawns, circuit constants stub`
- **Files:** `packages/world/airports/ypjt.json` (rwy 06/24, 1000 ft AGL pattern, left circuits)
- **Dependencies:** PR-07

### PR-09 — Aircraft placeholder — **M** (art-external)

- **Title:** `feat(assets): c172 placeholder glTF and chase cam bind`
- **Dependencies:** PR-07
- **Description:** Primitive OK; swap kit in Phase 1.

### PR-10 — Progress store — **M** (parallel)

- **Title:** `feat(progress): IndexedDB, export/import, activeLessonAttempt, durability flags`
- **Dependencies:** PR-02

### PR-11 — App shell, disclaimer, version banner — **M**

- **Title:** `feat(web): React shell, React Router, disclaimer, settings, appVersion footer`
- **Dependencies:** PR-10
- **Description:** Product language policy strings stub; private-mode warning.

### PR-12 — Lesson compiler — **S** (parallel)

- **Title:** `feat(tools): YAML lesson compile + schema validation`
- **Dependencies:** PR-01

### PR-13 — Lesson engine — **L**

- **Title:** `feat(lesson-engine): phases, evaluators, CriticalFault, mastery reports`
- **Dependencies:** PR-12, PR-04

### PR-14 — M1-L01 vertical slice — **M**

- **Title:** `feat(content): M1-L01 Lesson Lab end-to-end`
- **Dependencies:** PR-08, PR-11, PR-13
- **Description:** Phase 0 exit with Lab path; sanitized brief render.

### PR-15 — Coach HUD — **M**

- **Title:** `feat(web): coach HUD, ghost horizon, cue toaster, HUD horn icon`
- **Dependencies:** PR-14

### PR-16 — Debrief charts — **S**

- **Title:** `feat: flight trace debrief altitude/ASI charts`
- **Dependencies:** PR-14

### PR-17 — Module 0 + M0-PROF — **M**

- **Title:** `feat(content): Module 0 ground school and M0-PROF`
- **Dependencies:** PR-15
- **Description:** Default new-player path; remove Lab-only requirement for beginners.

### PR-18 — Module 1 full + sandbox unlock — **L**

- **Title:** `feat(content): M1 maneuvers, M1-PROF, adaptive tolerances`
- **Dependencies:** PR-17

### PR-19 — Free-flight sandbox — **M**

- **Title:** `feat(web): sandbox mode respecting unlock flags`
- **Dependencies:** PR-18

### PR-20a — Minimal audio (stall horn, RPM, UI) — **S** ⭐ before M2

- **Title:** `feat(audio): procedural WebAudio stall horn, engine RPM, UI beeps`
- **Dependencies:** PR-07
- **Description:** **Required dependency of PR-20.** Autoplay fallback: HUD horn icon already in PR-15.

### PR-20 — Module 2 stalls — **L**

- **Title:** `feat(sim+content): slow flight and stalls with safe freeze`
- **Dependencies:** PR-18, **PR-20a**, PR-15
- **Description:** Buffet + horn + HUD; acceptance A2 wired to cues.

### PR-21 — Ground handling & takeoff — **M**

- **Title:** `feat(sim-core): gear friction, nosewheel, takeoff roll (A4–A5)`
- **Dependencies:** PR-20, PR-04 acceptance complete

### PR-22 — Circuits Module 3 — **L**

- **Title:** `feat(content): circuit lessons, ghost path, YPJT pattern geometry`
- **Dependencies:** PR-21, PR-08

### PR-23 — Flare scoring — **M**

- **Title:** `feat(lesson-engine): flare and touchdown evaluators (A6–A7 feel)`
- **Dependencies:** PR-22

### PR-24 — Module 4 wind / GA / crosswind — **L**

- **Title:** `feat: steady wind model + M4 mastery tables`
- **Dependencies:** PR-23
- **Description:** **Thin v1 content complete** when merged + playtest.

### PR-25 — Radio + Module 5 — **L** (full campaign; can parallel after PR-22)

- **Title:** `feat: radio stack, phrase builder, M5 lessons (M5-L05 optional flag)`
- **Dependencies:** PR-22 (curriculum after M4 preferred; tech only needs circuits)
- **Description:** Timing windows ±5 s; keyword rubric.

### PR-26 — Terrain pipeline spike — **L** (art/data)

- **Title:** `chore(tools): DEM→tiles spike + kill-criteria harness`
- **Dependencies:** PR-08
- **Description:** Measure fps/MB/load; **on fail write ADR** (fallback 1→2→Open Q 8). Merge prototype tooling even if content flag stays off.

### PR-27 — Perth streaming — **L**

- **Title:** `feat(world): stream metro-coast tiles within budgets`
- **Dependencies:** PR-26 **pass** (or fallback art path)
- **Description:** Enable `regionPerthFull` only if budgets met.

### PR-28 — Landmarks — **M** (art-external)

- **Title:** `feat(world): P0–P2 landmarks blockouts`
- **Dependencies:** PR-27

### PR-29 — Module 6 nav — **L**

- **Title:** `feat(content): pilotage lessons and checkpoint evaluators`
- **Dependencies:** PR-28, PR-25

### PR-30 — Weather system — **L**

- **Title:** `feat(sim-core): layered wind, turb, visibility, cloud params + VFX`
- **Dependencies:** PR-24, PR-27

### PR-31 — Module 7 — **M**

- **Title:** `feat(content): weather decision lessons and minima scoring`
- **Dependencies:** PR-30

### PR-32 — Failure director — **M**

- **Title:** `feat(sim-core): scripted/random failure director`
- **Dependencies:** PR-05, PR-30

### PR-33 — Module 8 — **L**

- **Title:** `feat(content): emergencies and forced-landing mastery`
- **Dependencies:** PR-32, PR-25

### PR-34 — Rottnest world — **L** (art-external)

- **Title:** `feat(world): Rottnest + YRTI strip`
- **Dependencies:** PR-27

### PR-35 — Capstone M9 — **L**

- **Title:** `feat(content): Island Run multi-leg mid-save composite scoring`
- **Dependencies:** PR-29, PR-31, PR-33, PR-34

### PR-36 — Accessibility & remapping — **M**

- **Title:** `feat: a11y options, remapping UI, reduced-motion camera`
- **Dependencies:** PR-15, PR-06

### PR-37 — Rich audio beds — **M** (polish; after 20a)

- **Title:** `feat(audio): wind, environment, radio beds, mixer`
- **Dependencies:** PR-20a
- **Description:** Non-blocking for thin v1 if 20a shipped.

### PR-38 — Progressive cockpit — **L** (art-external)

- **Title:** `feat: six-pack fidelity and disclosure modes`
- **Dependencies:** PR-09, PR-18

### PR-39 — Challenges & adaptive difficulty — **M**

- **Title:** `feat(lesson-engine): bronze/silver/gold and adaptive tolerances`
- **Dependencies:** PR-18

### PR-40 — Electron + joystick stretch — **L**

- **Title:** `feat(desktop): Electron shell and joystick experimental map`
- **Dependencies:** PR-35, PR-36

### PR dependency overview (core + late path)

```mermaid
flowchart TD
  P01[PR01 Scaffold] --> P02[PR02 Config]
  P01 --> P06[PR06 Input]
  P01 --> P12[PR12 Compiler]
  P01 --> P10[PR10 Progress]
  P02 --> P10
  P02 --> P03[PR03 Math]
  P03 --> P04[PR04 FlightModel L]
  P04 --> P05[PR05 Systems]
  P04 --> P07[PR07 Babylon]
  P06 --> P07
  P07 --> P08[PR08 Runway]
  P07 --> P09[PR09 Aircraft]
  P07 --> P20a[PR20a MinAudio]
  P10 --> P11[PR11 Shell]
  P12 --> P13[PR13 LessonEngine]
  P04 --> P13
  P08 --> P14[PR14 M1-L01 Lab]
  P11 --> P14
  P13 --> P14
  P14 --> P15[PR15 CoachHUD]
  P14 --> P16[PR16 Debrief]
  P15 --> P17[PR17 M0]
  P17 --> P18[PR18 M1 Full]
  P18 --> P19[PR19 Sandbox]
  P18 --> P20[PR20 M2]
  P20a --> P20
  P20 --> P21[PR21 Takeoff]
  P21 --> P22[PR22 Circuits]
  P22 --> P23[PR23 Flare]
  P23 --> P24[PR24 M4 ThinV1]
  P22 --> P25[PR25 Radio]
  P08 --> P26[PR26 TerrainSpike]
  P26 -->|pass or fallback| P27[PR27 Perth]
  P27 --> P28[PR28 Landmarks]
  P28 --> P29[PR29 M6]
  P25 --> P29
  P24 --> P30[PR30 Weather]
  P27 --> P30
  P30 --> P31[PR31 M7]
  P05 --> P32[PR32 Failures]
  P30 --> P32
  P32 --> P33[PR33 M8]
  P27 --> P34[PR34 Rottnest]
  P29 --> P35[PR35 Capstone]
  P31 --> P35
  P33 --> P35
  P34 --> P35
  P15 --> P36[PR36 A11y]
  P20a --> P37[PR37 AudioBeds]
  P09 --> P38[PR38 Cockpit]
  P18 --> P38
  P18 --> P39[PR39 Adaptive]
  P35 --> P40[PR40 Electron]
  P36 --> P40
```

---

*End of design document v0.3 — 2026-08-12 (CriticalFault severity map + PR graph fix)*
