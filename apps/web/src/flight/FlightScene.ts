import {
  Color3,
  Color4,
  DirectionalLight,
  Engine,
  HemisphericLight,
  MeshBuilder,
  Scene,
  StandardMaterial,
  UniversalCamera,
  Vector3,
} from "@babylonjs/core";
import type { AircraftState } from "@fls/sim-core";

/** Minimal Babylon scene: sky-ish clear color, ground plane, runway strip, box aircraft. */
export class FlightScene {
  readonly engine: Engine;
  readonly scene: Scene;
  private camera: UniversalCamera;
  private aircraftRoot: ReturnType<typeof MeshBuilder.CreateBox>;
  private disposed = false;

  constructor(canvas: HTMLCanvasElement) {
    this.engine = new Engine(canvas, true, {
      preserveDrawingBuffer: true,
      stencil: true,
      adaptToDeviceRatio: true,
    });
    this.scene = new Scene(this.engine);
    this.scene.clearColor = new Color4(0.45, 0.68, 0.92, 1);

    this.camera = new UniversalCamera("cam", new Vector3(0, 40, -60), this.scene);
    this.camera.minZ = 0.3;
    this.camera.maxZ = 20000;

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

    // Runway strip (visual, along +Z for heading ~0 visual; aircraft may face 060)
    const runway = MeshBuilder.CreateGround("runway", { width: 40, height: 1400 }, this.scene);
    const rwyMat = new StandardMaterial("rwyMat", this.scene);
    rwyMat.diffuseColor = new Color3(0.22, 0.22, 0.24);
    rwyMat.specularColor = Color3.Black();
    runway.material = rwyMat;
    runway.position.y = 30.05;
    runway.rotation.y = (60 * Math.PI) / 180;

    // Centerline marks
    for (let i = -10; i <= 10; i++) {
      const mark = MeshBuilder.CreateGround(`cl${i}`, { width: 0.6, height: 18 }, this.scene);
      const m = new StandardMaterial(`clm${i}`, this.scene);
      m.diffuseColor = new Color3(0.92, 0.92, 0.9);
      m.emissiveColor = new Color3(0.2, 0.2, 0.18);
      mark.material = m;
      mark.position.y = 30.08;
      const along = i * 55;
      const h = (60 * Math.PI) / 180;
      mark.position.x = Math.sin(h) * along;
      mark.position.z = Math.cos(h) * along;
      mark.rotation.y = h;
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

    this.engine.runRenderLoop(() => {
      if (!this.disposed) this.scene.render();
    });

    window.addEventListener("resize", this.onResize);
  }

  private onResize = () => {
    this.engine.resize();
  };

  /** Map sim ENU (x east, y up, z north) into Babylon (x east, y up, z north) — same. */
  syncAircraft(ac: AircraftState): void {
    const p = ac.position;
    this.aircraftRoot.position.set(p.x, p.y, p.z);

    // yaw pitch roll from aircraft (heading true: 0 = north = +Z)
    const yaw = (ac.headingTrueDeg * Math.PI) / 180;
    const pitch = (ac.pitchDeg * Math.PI) / 180;
    const roll = (ac.bankDeg * Math.PI) / 180;
    // Babylon rotation: YXZ-ish via rotation quaternion simpler: set euler Y (yaw), X (-pitch?), Z (-roll)
    this.aircraftRoot.rotation.y = yaw;
    this.aircraftRoot.rotation.x = -pitch;
    this.aircraftRoot.rotation.z = -roll;

    // Chase camera follows pitch so the horizon moves when you raise or lower the nose
    const back = 18;
    const up = 5.2;
    const camX = p.x - Math.sin(yaw) * Math.cos(pitch) * back;
    const camZ = p.z - Math.cos(yaw) * Math.cos(pitch) * back;
    const camY = p.y + up - Math.sin(pitch) * 7;
    this.camera.position.set(camX, camY, camZ);
    this.camera.setTarget(new Vector3(p.x, p.y + 1.2 + Math.sin(pitch) * 3, p.z));
  }

  dispose(): void {
    this.disposed = true;
    window.removeEventListener("resize", this.onResize);
    this.scene.dispose();
    this.engine.dispose();
  }
}
