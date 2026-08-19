import {
  Color3,
  Color4,
  DirectionalLight,
  Engine,
  HemisphericLight,
  Mesh,
  MeshBuilder,
  Quaternion,
  Scene,
  StandardMaterial,
  UniversalCamera,
  Vector3,
  type LinesMesh,
} from "@babylonjs/core";
import { CIRCUIT, type AircraftState, type Course, type Hoop } from "@fls/sim-core";

export interface FlightSceneOptions {
  /** Fly-through rings. Far away they are glowing dots; close in they become hoops. */
  course?: Course | null;
}

export interface HoopViewState {
  nextIndex: number;
  passedIds: string[];
  missedIds: string[];
}

interface HoopVisual {
  hoop: Hoop;
  ring: Mesh;
  beacon: Mesh;
  halo: Mesh;
}

/** Minimal Babylon scene: sky-ish clear color, ground plane, runway strip, box aircraft. */
export class FlightScene {
  readonly engine: Engine;
  readonly scene: Scene;
  private camera: UniversalCamera;
  private aircraftRoot: ReturnType<typeof MeshBuilder.CreateBox>;
  private hoopVisuals: HoopVisual[] = [];
  private hoopPath: LinesMesh | null = null;
  private disposed = false;

  constructor(canvas: HTMLCanvasElement, options: FlightSceneOptions = {}) {
    this.engine = new Engine(canvas, true, {
      preserveDrawingBuffer: true,
      stencil: true,
      adaptToDeviceRatio: true,
    });
    this.scene = new Scene(this.engine);
    this.scene.clearColor = new Color4(0.45, 0.68, 0.92, 1);

    this.camera = new UniversalCamera("cam", new Vector3(0, 40, -60), this.scene);
    this.camera.minZ = 0.3;
    this.camera.maxZ = 45000;
    this.camera.inertia = 0;
    this.camera.inputs.clear();
    this.camera.upVector = Vector3.Up();

    const hemi = new HemisphericLight("hemi", new Vector3(0.2, 1, 0.3), this.scene);
    hemi.intensity = 0.85;
    hemi.groundColor = new Color3(0.25, 0.3, 0.2);

    const sun = new DirectionalLight("sun", new Vector3(-0.4, -1, 0.25), this.scene);
    sun.intensity = 0.7;

    this.scene.fogMode = Scene.FOGMODE_EXP2;
    this.scene.fogDensity = 0.00011;
    this.scene.fogColor = new Color3(0.58, 0.72, 0.9);

    // Ground
    const ground = MeshBuilder.CreateGround("ground", { width: 12000, height: 12000 }, this.scene);
    const groundMat = new StandardMaterial("groundMat", this.scene);
    groundMat.diffuseColor = new Color3(0.28, 0.42, 0.24);
    groundMat.specularColor = Color3.Black();
    ground.material = groundMat;
    ground.position.y = 30;

    // Visual attitude references — hangars, trees, and a distant ridge
    const hangarMat = new StandardMaterial("hangarMat", this.scene);
    hangarMat.diffuseColor = new Color3(0.55, 0.42, 0.28);
    hangarMat.specularColor = Color3.Black();
    for (let i = 0; i < 6; i++) {
      const hangar = MeshBuilder.CreateBox(`hangar${i}`, { width: 28, height: 8, depth: 18 }, this.scene);
      hangar.material = hangarMat;
      hangar.position.set(-80 - i * 40, 34, 40 + (i % 2) * 30);
    }
    const treeMat = new StandardMaterial("treeMat", this.scene);
    treeMat.diffuseColor = new Color3(0.16, 0.32, 0.16);
    treeMat.specularColor = Color3.Black();
    for (let i = 0; i < 40; i++) {
      const tree = MeshBuilder.CreateCylinder(`tree${i}`, { height: 10 + (i % 5), diameterTop: 0.4, diameterBottom: 5 }, this.scene);
      tree.material = treeMat;
      const ang = (i / 40) * Math.PI * 2;
      const r = 280 + (i * 37) % 520;
      tree.position.set(Math.sin(ang) * r, 35, Math.cos(ang) * r);
    }
    const ridge = MeshBuilder.CreateBox("ridge", { width: 2200, height: 90, depth: 380 }, this.scene);
    const ridgeMat = new StandardMaterial("ridgeMat", this.scene);
    ridgeMat.diffuseColor = new Color3(0.34, 0.4, 0.3);
    ridgeMat.specularColor = Color3.Black();
    ridge.material = ridgeMat;
    ridge.position.set(-900, 55, 2400);

    // Runway strip — size matches CIRCUIT scoring (grey paint).
    const runway = MeshBuilder.CreateGround(
      "runway",
      { width: CIRCUIT.runwayWidthM, height: CIRCUIT.runwayLengthM },
      this.scene,
    );
    const rwyMat = new StandardMaterial("rwyMat", this.scene);
    rwyMat.diffuseColor = new Color3(0.22, 0.22, 0.24);
    rwyMat.specularColor = Color3.Black();
    runway.material = rwyMat;
    runway.position.y = 30.05;
    runway.rotation.y = (CIRCUIT.runwayHeadingDeg * Math.PI) / 180;

    // Centerline + long final/upwind lead-in so the strip is findable from the circuit
    const h = (CIRCUIT.runwayHeadingDeg * Math.PI) / 180;
    for (let i = -45; i <= 45; i++) {
      const mark = MeshBuilder.CreateGround(`cl${i}`, { width: i % 8 === 0 ? 2.2 : 0.7, height: i % 8 === 0 ? 28 : 16 }, this.scene);
      const m = new StandardMaterial(`clm${i}`, this.scene);
      const lead = Math.abs(i) > 13;
      m.diffuseColor = lead ? new Color3(0.95, 0.75, 0.2) : new Color3(0.92, 0.92, 0.9);
      m.emissiveColor = lead ? new Color3(0.35, 0.25, 0.05) : new Color3(0.2, 0.2, 0.18);
      mark.material = m;
      mark.position.y = 30.08;
      const along = i * 70;
      mark.position.x = Math.sin(h) * along;
      mark.position.z = Math.cos(h) * along;
      mark.rotation.y = h;
    }
    // Threshold bars at each end
    for (const end of [-680, 680]) {
      const bar = MeshBuilder.CreateGround(`thr${end}`, { width: 36, height: 8 }, this.scene);
      const bm = new StandardMaterial(`thrm${end}`, this.scene);
      bm.diffuseColor = new Color3(0.95, 0.95, 0.92);
      bm.emissiveColor = new Color3(0.25, 0.25, 0.22);
      bar.material = bm;
      bar.position.y = 30.09;
      bar.position.x = Math.sin(h) * end;
      bar.position.z = Math.cos(h) * end;
      bar.rotation.y = h;
    }

    if (options.course && options.course.hoops.length > 0) {
      this.addCourse(options.course);
    }

    // Simple aircraft: fuselage + wing
    this.aircraftRoot = MeshBuilder.CreateBox(
      "fuse",
      { width: 1.2, height: 1.1, depth: 7.5 },
      this.scene,
    );
    const fuseMat = new StandardMaterial("fuseMat", this.scene);
    fuseMat.diffuseColor = new Color3(0.92, 0.93, 0.95);
    this.aircraftRoot.material = fuseMat;

    const wing = MeshBuilder.CreateBox("wing", { width: 11, height: 0.25, depth: 1.6 }, this.scene);
    const wingMat = new StandardMaterial("wingMat", this.scene);
    wingMat.diffuseColor = new Color3(0.85, 0.2, 0.18);
    wing.material = wingMat;
    wing.parent = this.aircraftRoot;
    wing.position.y = 0.55;

    const tail = MeshBuilder.CreateBox("tail", { width: 0.2, height: 1.6, depth: 1.2 }, this.scene);
    tail.material = fuseMat;
    tail.parent = this.aircraftRoot;
    tail.position.z = -3.2;
    tail.position.y = 1.0;

    const nose = MeshBuilder.CreateCylinder("nose", { height: 1.8, diameterTop: 0.15, diameterBottom: 1.05 }, this.scene);
    const noseMat = new StandardMaterial("noseMat", this.scene);
    noseMat.diffuseColor = new Color3(0.95, 0.75, 0.12);
    noseMat.emissiveColor = new Color3(0.25, 0.18, 0.02);
    nose.material = noseMat;
    nose.parent = this.aircraftRoot;
    nose.rotation.x = Math.PI / 2;
    nose.position.z = 4.4;

    window.addEventListener("resize", this.onResize);
  }

  private addCourse(course: Course): void {
    const pathPts = course.hoops.map((h) => new Vector3(h.position.x, h.position.y, h.position.z));
    if (pathPts.length >= 2) {
      this.hoopPath = MeshBuilder.CreateLines("hoopPath", { points: pathPts }, this.scene);
      this.hoopPath.color = new Color3(0.35, 0.75, 0.88);
      this.hoopPath.alpha = 0.45;
    }

    for (const hoop of course.hoops) {
      const center = new Vector3(hoop.position.x, hoop.position.y, hoop.position.z);
      const ringPath = hoopRingPath(center, hoop.headingTrueDeg, hoop.radiusM, 40);
      const tubeR = Math.max(2.4, hoop.radiusM * 0.045);
      const ring = MeshBuilder.CreateTube(
        `hoop-${hoop.id}`,
        { path: ringPath, radius: tubeR, tessellation: 8, cap: 0, sideOrientation: Mesh.DOUBLESIDE },
        this.scene,
      );
      const ringMat = unlitMat(this.scene, `hoopMat-${hoop.id}`, new Color3(0.25, 0.85, 0.95));
      ring.material = ringMat;
      ring.isPickable = false;

      const haloPath = hoopRingPath(center, hoop.headingTrueDeg, hoop.radiusM * 1.08, 28);
      const halo = MeshBuilder.CreateTube(
        `halo-${hoop.id}`,
        { path: haloPath, radius: tubeR * 2.2, tessellation: 6, cap: 0, sideOrientation: Mesh.DOUBLESIDE },
        this.scene,
      );
      const haloMat = unlitMat(this.scene, `haloMat-${hoop.id}`, new Color3(0.95, 0.72, 0.18), 0.28);
      halo.material = haloMat;
      halo.isPickable = false;
      halo.setEnabled(false);

      const beacon = MeshBuilder.CreateSphere(`beacon-${hoop.id}`, { diameter: 10, segments: 10 }, this.scene);
      beacon.position.copyFrom(center);
      const beaconMat = unlitMat(this.scene, `beaconMat-${hoop.id}`, new Color3(0.4, 0.9, 1));
      beacon.material = beaconMat;
      beacon.isPickable = false;
      beacon.billboardMode = Mesh.BILLBOARDMODE_ALL;

      this.hoopVisuals.push({ hoop, ring, beacon, halo });
    }
  }

  /** Update ring colours / LOD from course progress and aircraft position. */
  syncHoops(state: HoopViewState, ac: AircraftState): void {
    if (this.disposed || this.hoopVisuals.length === 0) return;
    const passed = new Set(state.passedIds);
    const missed = new Set(state.missedIds);
    const acPos = new Vector3(ac.position.x, ac.position.y, ac.position.z);

    for (let i = 0; i < this.hoopVisuals.length; i++) {
      const vis = this.hoopVisuals[i]!;
      const center = new Vector3(vis.hoop.position.x, vis.hoop.position.y, vis.hoop.position.z);
      const dist = Vector3.Distance(acPos, center);
      const isNext = i === state.nextIndex;
      const isSoon = i > state.nextIndex && i <= state.nextIndex + 2;
      // Only colour resolved rings from *this* lap so looping sandboxes reset.
      const doneThisLap = i < state.nextIndex;
      const isPassed = doneThisLap && passed.has(vis.hoop.id);
      const isMissed = doneThisLap && missed.has(vis.hoop.id);

      const color = isNext
        ? new Color3(1, 0.78, 0.18)
        : isSoon
          ? new Color3(0.35, 0.9, 1)
          : new Color3(0.18, 0.5, 0.62);

      const ringMat = vis.ring.material as StandardMaterial;
      const beaconMat = vis.beacon.material as StandardMaterial;
      const haloMat = vis.halo.material as StandardMaterial;
      // Dim the ring when you are inside it so the tube does not wash the view.
      const inside = dist < vis.hoop.radiusM * 1.15;
      const emit = inside ? color.scale(0.22) : color;
      ringMat.emissiveColor = emit;
      ringMat.diffuseColor = color.scale(0.35);
      beaconMat.emissiveColor = color;
      beaconMat.diffuseColor = color;
      haloMat.emissiveColor = color;

      const showRing = !isPassed && !isMissed && (isNext || isSoon || dist < 3200);
      vis.ring.setEnabled(showRing);
      vis.halo.setEnabled(isNext && dist < 2200 && !inside);

      const worldDia = Math.max(12, Math.min(90, dist * 0.009));
      vis.beacon.scaling.setAll(worldDia / 10);
      vis.beacon.setEnabled(!isPassed && !isMissed && dist > vis.hoop.radiusM * 1.4);
    }
  }

  private onResize = () => {
    this.engine.resize();
  };

  /** Map sim ENU (x east, y up, z north) into Babylon (x east, y up, z north) — same. */
  syncAircraft(ac: AircraftState): void {
    if (this.disposed) return;
    const p = ac.position;
    if (![p.x, p.y, p.z, ac.headingTrueDeg, ac.pitchDeg, ac.bankDeg].every(Number.isFinite)) {
      return;
    }
    this.aircraftRoot.position.set(p.x, p.y, p.z);

    // Heading 0 = north = +Z. Quaternion avoids Euler-order tilt after a 90° turn.
    const yaw = (ac.headingTrueDeg * Math.PI) / 180;
    const pitch = (ac.pitchDeg * Math.PI) / 180;
    const roll = (ac.bankDeg * Math.PI) / 180;
    this.aircraftRoot.rotationQuaternion = Quaternion.RotationYawPitchRoll(yaw, -pitch, -roll);

    // Chase along the *path* so a rudder input is visible: the aeroplane yaws
    // under the camera (E = nose right) instead of the whole world snapping.
    const trackRad = ((ac.trackDeg ?? ac.headingTrueDeg) * Math.PI) / 180;
    const back = 18;
    const up = 5.2;
    const camX = p.x - Math.sin(trackRad) * Math.cos(pitch) * back;
    const camZ = p.z - Math.cos(trackRad) * Math.cos(pitch) * back;
    const camY = p.y + up - Math.sin(pitch) * 7;
    this.camera.position.set(camX, camY, camZ);
    const aimY = p.y + 1.2 + Math.sin(pitch) * 3;
    const dx = p.x - camX;
    const dy = aimY - camY;
    const dz = p.z - camZ;
    const horiz = Math.hypot(dx, dz) || 1;
    this.camera.upVector.copyFrom(Vector3.Up());
    this.camera.rotationQuaternion = Quaternion.RotationYawPitchRoll(
      Math.atan2(dx, dz),
      -Math.atan2(dy, horiz),
      0,
    );
  }

  render(): void {
    if (!this.disposed) this.scene.render();
  }

  dispose(): void {
    this.disposed = true;
    window.removeEventListener("resize", this.onResize);
    this.engine.stopRenderLoop();
    this.scene.dispose();
    this.engine.dispose();
  }
}

function hoopRingPath(center: Vector3, headingDeg: number, radius: number, segs: number): Vector3[] {
  const h = (headingDeg * Math.PI) / 180;
  const rx = Math.cos(h);
  const rz = -Math.sin(h);
  const pts: Vector3[] = [];
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    pts.push(
      new Vector3(
        center.x + rx * Math.cos(a) * radius,
        center.y + Math.sin(a) * radius,
        center.z + rz * Math.cos(a) * radius,
      ),
    );
  }
  return pts;
}

function unlitMat(scene: Scene, name: string, color: Color3, alpha = 1): StandardMaterial {
  const m = new StandardMaterial(name, scene);
  m.diffuseColor = color.scale(0.4);
  m.emissiveColor = color;
  m.specularColor = Color3.Black();
  m.disableLighting = true;
  m.fogEnabled = false;
  m.backFaceCulling = false;
  m.alpha = alpha;
  if (alpha < 1) {
    m.transparencyMode = 2;
  }
  return m;
}
