import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { COMEDY, comedyReady, comedyTriggered, revenueCrisis, slaPanic } from "./comedy";
import { FolderCanvas, SCENE_COLORS, actionHex, actionNumber, makeBeltTexture, makeGridTexture, makeSignTexture, makeWindowTexture } from "./sceneTextures";
import type { CaseInstance, Decision, EventType, Phase } from "./types";

interface FlyingSlot {
  group: THREE.Group;
  mesh: THREE.Mesh;
  active: boolean;
  t: number;
  delay: number;
  duration: number;
  sx: number;
  sy: number;
  sz: number;
  tx: number;
  ty: number;
  tz: number;
  spin: number;
}

interface ChuteBundle {
  group: THREE.Group;
  accentMaterial: THREE.MeshStandardMaterial;
  ring: THREE.Mesh;
  baseX: number;
  baseY: number;
  baseZ: number;
  flash: number;
}


const SHRED_SMOKE_HEX = "#9aa7b4";
const FIRE_HEX = "#ff7a3c";
/** Позиция вентиля у кулера (задачка 1.3): правый дальний угол офиса. */
const FIRE_VENT = { x: 8.6, y: 0.9, z: -7.4 } as const;

const CHUTE_POSITIONS: Record<Decision, { x: number; y: number; z: number; label: string; sub: string }> = {
  remove: { x: -6.2, y: 1.35, z: 0.6, label: "УДАЛИТЬ", sub: "A / ←  ·  СВАЙП ВЛЕВО" },
  escalate: { x: 0, y: 1.35, z: -5.3, label: "ЭСКАЛАЦИЯ", sub: "W / ↑  ·  СВАЙП ВВЕРХ" },
  keep: { x: 6.2, y: 1.35, z: 0.6, label: "ОСТАВИТЬ", sub: "D / →  ·  СВАЙП ВПРАВО" },
};

export class OfficeScene {
  readonly renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private geometries = new Set<THREE.BufferGeometry>();
  private materials = new Set<THREE.Material>();
  private textures = new Set<THREE.Texture>();

  private boxCache = new Map<string, THREE.BufferGeometry>();
  private cylCache = new Map<string, THREE.BufferGeometry>();

  private matCream: THREE.MeshStandardMaterial;
  private matInk: THREE.MeshStandardMaterial;
  /** Косметика офиса по должности (4.2): стены, кресло, кружка. */
  private matWall: THREE.MeshStandardMaterial;
  private matChair: THREE.MeshStandardMaterial;
  private matMug: THREE.MeshStandardMaterial;
  private matMetal: THREE.MeshStandardMaterial;
  private matCyan: THREE.MeshStandardMaterial;
  private matMint: THREE.MeshStandardMaterial;
  private matCoral: THREE.MeshStandardMaterial;
  private matAmber: THREE.MeshStandardMaterial;

  private stampHead = new THREE.Group();
  private stampPadMaterial: THREE.MeshStandardMaterial;
  private activeFolder = new THREE.Group();
  private folderCanvas = new FolderCanvas();
  private stampAnim = -1;
  private lastStampColor: string = SCENE_COLORS.cyan;

  private robot = new THREE.Group();
  private robotEyes: THREE.Mesh[] = [];
  private robotEyeMaterial: THREE.MeshStandardMaterial;
  private robotArrow = new THREE.Group();
  private robotArrowMaterial: THREE.MeshStandardMaterial;
  private robotReaction = 0;
  private robotReactionGood = true;
  private aiGlitch = false;
  private eyePupil: THREE.Mesh | null = null;
  private eyeRingMaterial: THREE.MeshStandardMaterial | null = null;

  private beltTexture: THREE.CanvasTexture;
  private parcels: THREE.Group[] = [];
  private chutes: Record<Decision, ChuteBundle>;
  private hitboxes: THREE.Mesh[] = [];
  private flying: FlyingSlot[] = [];
  private flyingCursor = 0;
  private flyingMaterials: Record<Decision, THREE.MeshStandardMaterial>;

  // Fixed-size particle pool (zero per-frame allocation).
  private readonly particleCapacity = 260;
  private particlePositions = new Float32Array(this.particleCapacity * 3);
  private particleColors = new Float32Array(this.particleCapacity * 3);
  private particleVelocities = new Float32Array(this.particleCapacity * 3);
  private particleLife = new Float32Array(this.particleCapacity);
  private particleCursor = 0;
  private particleGeometry = new THREE.BufferGeometry();
  private particlePoints: THREE.Points;

  private steamPositions = new Float32Array(18 * 3);
  private steamPoints: THREE.Points;

  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private pointerTarget = new THREE.Vector2();
  private pointerSmooth = new THREE.Vector2();
  private hoveredAction: Decision | null = null;
  private chuteDecor: THREE.Mesh[] = [];

  private manualOffsetX = 0;
  private manualOffsetZ = 0;
  private shake = 0;
  private worldTime = 0;
  private celebrateTime = 0;
  private dangerLevel = 0;
  private primeTime = false;
  private aiAction: Decision = "keep";
  private currentPhase: Phase = "title";
  private currentDay = 1;
  private minMetric = 80;
  private revenueMetric = 80;
  private slaLeft = 0;
  private fps = 60;
  private lastRenderTime = 0;
  private isPortrait = false;
  private gpuRenderer = "unknown";

  // — Физическая комедия (задача 1.3) —
  /** Удалений/эскалаций за смену, прилетевших из модели через syncComedy(). */
  private dayRemovals = 0;
  private dayEscalations = 0;
  private lastShredAt = -99;
  private lastPneumoAt = -99;
  private lastFireAt = -99;
  private lastPanicAt = -99;
  private shredSmokeTime = 0;
  private chairTwitch = 0;
  private robotTwitch = 0;
  /** Low-quality tier (QUALITY.PARTICLES_LOW): комедийные эффекты полностью отключаются. */
  private lowQuality = false;
  private autoDegradeTime = 0;
  private chair = new THREE.Group();
  private avatar = new THREE.Group();
  private robotJitter = 0;
  private cameraPunch = 0;

  private onPickAction: ((action: Decision) => void) | null = null;
  private canvas: HTMLCanvasElement;
  private downX = 0;
  private downY = 0;
  private readonly boundPointerMove: (e: PointerEvent) => void;
  private readonly boundPointerDown: (e: PointerEvent) => void;
  private readonly boundPointerUp: (e: PointerEvent) => void;
  private readonly boundPointerLeave: () => void;

  constructor(canvas: HTMLCanvasElement, onPickAction: (action: Decision) => void) {
    this.canvas = canvas;
    this.onPickAction = onPickAction;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;

    const gl = this.renderer.getContext();
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    if (ext) this.gpuRenderer = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL));

    this.camera = new THREE.PerspectiveCamera(43, 16 / 9, 0.1, 120);
    this.scene.background = new THREE.Color(0x101923);
    this.scene.fog = new THREE.FogExp2(0x101923, 0.025);

    this.matCream = this.material(0xf2ead7, 0.58, 0.05);
    this.matInk = this.material(0x1a2834, 0.62, 0.18);
    this.matWall = this.material(0x1c303e, 0.35, 0.35);
    this.matChair = this.material(0x1a2834, 0.62, 0.18);
    this.matMug = this.material(0xf2ead7, 0.5, 0.05);
    this.matMetal = this.material(0x314453, 0.38, 0.65);
    this.matCyan = this.material(0x4dd6e5, 0.35, 0.2, 0x167b89, 0.75);
    this.matMint = this.material(0x53e6a5, 0.42, 0.15, 0x19784f, 0.55);
    this.matCoral = this.material(0xff5f64, 0.45, 0.12, 0x8f1f29, 0.65);
    this.matAmber = this.material(0xffc857, 0.45, 0.15, 0x8b5d0c, 0.6);
    this.stampPadMaterial = this.material(0x4dd6e5, 0.5, 0.1, 0x167b89, 0.5);
    this.robotEyeMaterial = this.material(0x4dd6e5, 0.25, 0.1, 0x4dd6e5, 1.4);
    this.robotArrowMaterial = this.material(0x53e6a5, 0.35, 0.1, 0x53e6a5, 1.1);

    this.flyingMaterials = {
      keep: new THREE.MeshStandardMaterial({ color: 0xbdf7da, emissive: 0x16784e, emissiveIntensity: 0.35, roughness: 0.6 }),
      remove: new THREE.MeshStandardMaterial({ color: 0xffc4c6, emissive: 0x8f1f29, emissiveIntensity: 0.3, roughness: 0.6 }),
      escalate: new THREE.MeshStandardMaterial({ color: 0xffe3a3, emissive: 0x8b5d0c, emissiveIntensity: 0.3, roughness: 0.6 }),
    };
    Object.values(this.flyingMaterials).forEach((m) => this.materials.add(m));

    this.textures.add(this.folderCanvas.texture);
    this.beltTexture = this.keepTexture(makeBeltTexture());

    // Lights
    const hemi = new THREE.HemisphereLight(0xbdeaf2, 0x19222e, 1.5);
    this.scene.add(hemi);
    const key = new THREE.DirectionalLight(0xfff0d6, 2.4);
    key.position.set(5, 13, 8);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -12;
    key.shadow.camera.right = 12;
    key.shadow.camera.top = 12;
    key.shadow.camera.bottom = -12;
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 35;
    key.shadow.bias = -0.0005;
    this.scene.add(key);
    const cyanFill = new THREE.PointLight(0x4dd6e5, 12, 20, 2);
    cyanFill.position.set(-7, 5, -3);
    this.scene.add(cyanFill);
    const warmFill = new THREE.PointLight(0xffa94d, 10, 18, 2);
    warmFill.position.set(7, 4, 2);
    this.scene.add(warmFill);

    this.buildRoom();
    this.buildConveyor();
    this.chutes = {
      remove: this.buildChute("remove"),
      escalate: this.buildChute("escalate"),
      keep: this.buildChute("keep"),
    };
    this.buildDesk();
    this.buildRobot();
    this.buildFlyingPool();
    this.particlePoints = this.buildParticles();
    this.steamPoints = this.buildSteam();

    this.resize();

    this.boundPointerMove = (e: PointerEvent) => this.handlePointerMove(e);
    this.boundPointerDown = (e: PointerEvent) => {
      this.downX = e.clientX;
      this.downY = e.clientY;
    };
    this.boundPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - this.downX, e.clientY - this.downY);
      if (dist < 10 && this.hoveredAction && this.currentPhase === "playing") {
        this.onPickAction?.(this.hoveredAction);
      }
    };
    this.boundPointerLeave = () => {
      this.hoveredAction = null;
      this.pointerTarget.set(0, 0);
    };

    canvas.addEventListener("pointermove", this.boundPointerMove);
    canvas.addEventListener("pointerdown", this.boundPointerDown);
    canvas.addEventListener("pointerup", this.boundPointerUp);
    canvas.addEventListener("pointerleave", this.boundPointerLeave);
  }

  private keepTexture<T extends THREE.Texture>(texture: T): T {
    this.textures.add(texture);
    return texture;
  }

  private material(color: number, roughness = 0.6, metalness = 0.1, emissive = 0x000000, emissiveIntensity = 0): THREE.MeshStandardMaterial {
    const m = new THREE.MeshStandardMaterial({ color, roughness, metalness, emissive, emissiveIntensity });
    this.materials.add(m);
    return m;
  }

  private boxGeo(w: number, h: number, d: number, radius = 0.05): THREE.BufferGeometry {
    const key = `${w}|${h}|${d}|${radius}`;
    const existing = this.boxCache.get(key);
    if (existing) return existing;
    const geo = radius > 0 ? new RoundedBoxGeometry(w, h, d, 2, Math.min(radius, w * 0.3, h * 0.3, d * 0.3)) : new THREE.BoxGeometry(w, h, d);
    this.boxCache.set(key, geo);
    this.geometries.add(geo);
    return geo;
  }

  private cylGeo(rt: number, rb: number, h: number, seg = 20): THREE.BufferGeometry {
    const key = `${rt}|${rb}|${h}|${seg}`;
    const existing = this.cylCache.get(key);
    if (existing) return existing;
    const geo = new THREE.CylinderGeometry(rt, rb, h, seg);
    this.cylCache.set(key, geo);
    this.geometries.add(geo);
    return geo;
  }

  private box(w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = this.scene, radius = 0.05): THREE.Mesh {
    const mesh = new THREE.Mesh(this.boxGeo(w, h, d, radius), mat);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }

  private cyl(rt: number, rb: number, h: number, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = this.scene, seg = 20): THREE.Mesh {
    const mesh = new THREE.Mesh(this.cylGeo(rt, rb, h, seg), mat);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }

  private buildRoom(): void {
    const gridTexture = this.keepTexture(makeGridTexture());
    const floorMat = new THREE.MeshStandardMaterial({ map: gridTexture, roughness: 0.86, metalness: 0.08 });
    this.materials.add(floorMat);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(58, 52), floorMat);
    this.geometries.add(floor.geometry);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Back glass wall frame and columns.
    const wallMat = this.matWall;
    this.box(32, 1.1, 0.6, wallMat, 0, 0.55, -12);
    this.box(32, 0.5, 0.6, wallMat, 0, 10.8, -12);
    for (let x = -15; x <= 15; x += 5) {
      this.box(0.35, 10.5, 0.5, wallMat, x, 5.4, -12);
    }

    // City skyline outside glass, one instanced draw call.
    const windowTex = this.keepTexture(makeWindowTexture());
    const cityMat = new THREE.MeshStandardMaterial({ map: windowTex, emissiveMap: windowTex, emissive: 0x7fddea, emissiveIntensity: 0.38, roughness: 0.75 });
    this.materials.add(cityMat);
    const cityGeo = new THREE.BoxGeometry(1, 1, 1);
    this.geometries.add(cityGeo);
    const city = new THREE.InstancedMesh(cityGeo, cityMat, 34);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 34; i++) {
      const col = (i % 17) - 8;
      const row = Math.floor(i / 17);
      const h = 5 + ((i * 7) % 13);
      dummy.position.set(col * 2.6 + (row % 2), h * 0.5 - 1.2, -15 - row * 4 - (i % 3));
      dummy.scale.set(1.9, h, 1.9);
      dummy.updateMatrix();
      city.setMatrixAt(i, dummy.matrix);
    }
    city.instanceMatrix.needsUpdate = true;
    this.scene.add(city);

    // Giant corporate surveillance eye.
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(0, 6.6, -11.4);
    const ringMat = this.material(0x4dd6e5, 0.3, 0.2, 0x4dd6e5, 1.2);
    this.eyeRingMaterial = ringMat;
    const outerRing = new THREE.Mesh(new THREE.TorusGeometry(1.65, 0.11, 12, 48), ringMat);
    outerRing.scale.y = 0.66;
    this.geometries.add(outerRing.geometry);
    eyeGroup.add(outerRing);
    const irisMat = this.material(0x14212b, 0.5, 0.3);
    const iris = new THREE.Mesh(new THREE.CircleGeometry(1.25, 36), irisMat);
    iris.scale.y = 0.68;
    this.geometries.add(iris.geometry);
    eyeGroup.add(iris);
    this.eyePupil = new THREE.Mesh(this.cylGeo(0.36, 0.36, 0.16, 28), ringMat);
    this.eyePupil.rotation.x = Math.PI / 2;
    this.eyePupil.position.z = 0.08;
    eyeGroup.add(this.eyePupil);
    this.scene.add(eyeGroup);

    this.addWallSign("MegaCore", "НАМ МОЖНО ДОВЕРЯТЬ*", -7.4, 6.5, -11.35, "#1a2c39", "#53e6a5", 5.4, 1.8);
    this.addWallSign("Trust & Safety", "ЛЮДИ ПЕРЕД МЕТРИКАМИ (почти)", 7.4, 6.5, -11.35, "#1a2c39", "#4dd6e5", 5.4, 1.8);

    // Server racks and blinking LEDs on the sides.
    const rackMat = this.material(0x202f3b, 0.5, 0.45);
    for (const x of [-11, -9.3, 9.3, 11]) {
      this.box(1.4, 4.6, 1.6, rackMat, x, 2.3, -8.6, this.scene, 0.1);
      for (let row = 0; row < 5; row++) {
        const led = this.box(0.85, 0.08, 0.05, row % 2 ? this.matMint : this.matCyan, x, 0.7 + row * 0.8, -7.76, this.scene, 0.01);
        this.chuteDecor.push(led);
      }
    }

    // Potted geometric synth-plants.
    const potMat = this.material(0xe36d4f, 0.7, 0.05);
    const leafMat = this.material(0x3fbf87, 0.7, 0);
    for (const x of [-8.6, 8.6]) {
      this.cyl(0.45, 0.32, 0.8, potMat, x, 0.4, 3.4, this.scene, 14);
      for (let k = 0; k < 5; k++) {
        const leaf = new THREE.Mesh(this.cylGeo(0.02, 0.2, 1.4, 6), leafMat);
        leaf.position.set(x + (k - 2) * 0.16, 1.35, 3.4);
        leaf.rotation.z = (k - 2) * 0.22;
        this.geometries.add(leaf.geometry);
        this.scene.add(leaf);
      }
    }
  }

  private addWallSign(title: string, sub: string, x: number, y: number, z: number, bg: string, accent: string, w: number, h: number): void {
    const { texture, canvas } = makeSignTexture(title, sub, bg, accent);
    this.keepTexture(texture);
    const mat = new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.5 });
    this.materials.add(mat);
    const planeGeo = new THREE.PlaneGeometry(w, (w * canvas.height) / canvas.width);
    this.geometries.add(planeGeo);
    const plane = new THREE.Mesh(planeGeo, mat);
    plane.position.set(x, y, z);
    this.scene.add(plane);
  }

  private buildConveyor(): void {
    const beltMat = new THREE.MeshStandardMaterial({ map: this.beltTexture, roughness: 0.72, metalness: 0.2 });
    this.materials.add(beltMat);
    const belt = this.box(24, 0.24, 1.9, beltMat, 0, 1.22, -3.1, this.scene, 0.06);
    belt.receiveShadow = true;
    this.box(24.2, 0.22, 0.12, this.matMetal, 0, 1.4, -4.08);
    this.box(24.2, 0.22, 0.12, this.matMetal, 0, 1.4, -2.12);
    for (let x = -10; x <= 10; x += 4) {
      this.box(0.35, 1.2, 1.6, this.matMetal, x, 0.6, -3.1);
    }

    for (let i = 0; i < 7; i++) {
      const group = new THREE.Group();
      const hueMat = i % 3 === 0 ? this.matCream : i % 3 === 1 ? this.material(0xdde7e6, 0.6, 0.02) : this.matCream;
      const folder = this.box(1.05, 0.16, 1.3, hueMat, 0, 0.08, 0, group, 0.04);
      folder.castShadow = true;
      const bandMat = i % 3 === 0 ? this.matCoral : i % 3 === 1 ? this.matMint : this.matAmber;
      this.box(0.22, 0.18, 1.32, bandMat, -0.28, 0.09, 0, group, 0.02);
      this.box(0.65, 0.04, 0.5, this.matInk, 0.12, 0.18, 0, group, 0.01);
      group.position.set(-11 + i * 3.3, 1.36, -3.1 + (i % 2 ? 0.08 : -0.08));
      group.rotation.y = (i % 3 - 1) * 0.08;
      this.scene.add(group);
      this.parcels.push(group);
    }
  }

  private buildChute(action: Decision): ChuteBundle {
    const spec = CHUTE_POSITIONS[action];
    const accentHex = actionNumber(action);
    const accentMaterial = this.material(accentHex, 0.35, 0.25, accentHex, 0.55);
    const group = new THREE.Group();
    group.position.set(spec.x, 0, spec.z);

    if (action === "remove") {
      // Industrial shredder with hazard stripe rim and rotating rollers.
      const body = this.box(2.5, 1.5, 2.2, this.matMetal, 0, 0.75, 0, group, 0.16);
      body.castShadow = true;
      this.box(2.25, 0.18, 0.72, accentMaterial, 0, 1.54, 0.1, group, 0.05);
      this.box(1.95, 0.06, 0.42, this.matInk, 0, 1.64, 0.1, group, 0.02);
      for (let i = -3; i <= 3; i++) {
        const tooth = this.cyl(0.11, 0.11, 0.36, this.matCream, i * 0.26, 1.66, 0.1, group, 10);
        tooth.rotation.x = Math.PI / 2;
      }
      for (let i = -2; i <= 2; i++) {
        const stripe = this.box(0.2, 0.25, 0.03, i % 2 ? this.matAmber : this.matInk, i * 0.38, 0.85, 1.12, group, 0.01);
        stripe.rotation.z = 0.4;
      }
    } else if (action === "keep") {
      // Broadcast portal with glowing torus rings.
      this.cyl(1.45, 1.6, 0.3, this.matMetal, 0, 0.15, 0, group, 32);
      const ringGeo = new THREE.TorusGeometry(1.2, 0.14, 14, 42);
      this.geometries.add(ringGeo);
      const portal = new THREE.Mesh(ringGeo, accentMaterial);
      portal.position.y = 1.7;
      group.add(portal);
      const innerGeo = new THREE.CircleGeometry(1.05, 36);
      this.geometries.add(innerGeo);
      const innerMat = new THREE.MeshBasicMaterial({ color: 0x53e6a5, transparent: true, opacity: 0.2, side: THREE.DoubleSide });
      this.materials.add(innerMat);
      const inner = new THREE.Mesh(innerGeo, innerMat);
      inner.position.y = 1.7;
      group.add(inner);
      this.chuteDecor.push(inner as unknown as THREE.Mesh);
      this.box(0.35, 1.2, 0.5, this.matMetal, -1.2, 0.7, 0, group);
      this.box(0.35, 1.2, 0.5, this.matMetal, 1.2, 0.7, 0, group);
    } else {
      // Pneumatic escalation tube.
      const glassMat = new THREE.MeshStandardMaterial({
        color: 0xffd56b,
        roughness: 0.15,
        metalness: 0.05,
        transparent: true,
        opacity: 0.32,
      });
      this.materials.add(glassMat);
      this.cyl(0.95, 1.15, 0.4, this.matMetal, 0, 0.2, 0, group, 28);
      const tubeGeo = new THREE.CylinderGeometry(0.86, 0.86, 3.2, 28, 1, true);
      this.geometries.add(tubeGeo);
      const tube = new THREE.Mesh(tubeGeo, glassMat);
      tube.position.y = 1.95;
      group.add(tube);
      for (const y of [0.55, 1.65, 2.75, 3.55]) {
        const ringGeo = new THREE.TorusGeometry(0.89, 0.08, 10, 30);
        this.geometries.add(ringGeo);
        const ring = new THREE.Mesh(ringGeo, accentMaterial);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = y;
        group.add(ring);
      }
      this.cyl(0.28, 0.28, 2.8, accentMaterial, 0, 1.9, 0, group, 16);
      this.cyl(1.05, 0.95, 0.28, this.matMetal, 0, 3.68, 0, group, 28);
    }

    // Status floor ring and clickable label board.
    const ringGeo = new THREE.RingGeometry(1.65, 1.95, 40);
    this.geometries.add(ringGeo);
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: accentHex, transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
    this.materials.add(ring.material);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    group.add(ring);

    const { texture, canvas } = makeSignTexture(spec.label, spec.sub, "#16232e", actionHex(action));
    this.keepTexture(texture);
    const signMat = new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.32, roughness: 0.5 });
    this.materials.add(signMat);
    const signGeo = new THREE.PlaneGeometry(3.4, (3.4 * canvas.height) / canvas.width);
    this.geometries.add(signGeo);
    const sign = new THREE.Mesh(signGeo, signMat);
    sign.position.set(0, 3.65, action === "escalate" ? -0.6 : -1.25);
    sign.rotation.x = -0.08;
    group.add(sign);
    this.box(3.52, 1.26, 0.1, this.matInk, 0, 3.65, action === "escalate" ? -0.67 : -1.32, group, 0.08);

    // Invisible raycast hit volume.
    const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
    this.materials.add(hitMat);
    const hitGeo = new THREE.BoxGeometry(4.2, 4.8, 4);
    this.geometries.add(hitGeo);
    const hitbox = new THREE.Mesh(hitGeo, hitMat);
    hitbox.position.set(0, 2.2, 0);
    hitbox.userData.action = action;
    group.add(hitbox);
    this.hitboxes.push(hitbox);

    this.scene.add(group);
    return { group, accentMaterial, ring, baseX: spec.x, baseY: 0, baseZ: spec.z, flash: 0 };
  }

  private buildDesk(): void {
    // Main desk and trim.
    const top = this.box(8.4, 0.32, 3.9, this.matInk, 0, 1.12, 1.1, this.scene, 0.14);
    top.receiveShadow = true;
    top.castShadow = true;
    this.box(8.5, 0.08, 3.96, this.matCyan, 0, 1.24, 1.1, this.scene, 0.03);
    this.box(7.9, 0.1, 3.6, this.matInk, 0, 1.3, 1.1, this.scene, 0.05);
    for (const x of [-3.6, 3.6]) {
      for (const z of [-0.3, 2.5]) this.box(0.28, 1.1, 0.28, this.matMetal, x, 0.55, z);
    }

    // Three physical decision buttons on desk edge (visual rhyme with DOM buttons).
    const xs: Array<[number, THREE.MeshStandardMaterial]> = [[-2.6, this.matCoral], [0, this.matAmber], [2.6, this.matMint]];
    for (const [x, mat] of xs) {
      this.cyl(0.48, 0.55, 0.16, this.matMetal, x, 1.4, 2.65, this.scene, 28);
      this.cyl(0.38, 0.4, 0.2, mat, x, 1.52, 2.65, this.scene, 28);
    }

    // Keyboard with instanced keys.
    this.box(2.3, 0.1, 0.85, this.matMetal, 0, 1.38, 2.0, this.scene, 0.04);
    const keyGeo = this.boxGeo(0.13, 0.06, 0.12, 0.015);
    const keyMesh = new THREE.InstancedMesh(keyGeo, this.matCream, 44);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 44; i++) {
      dummy.position.set(-0.98 + (i % 11) * 0.195, 1.46, 1.76 + Math.floor(i / 11) * 0.17);
      dummy.updateMatrix();
      keyMesh.setMatrixAt(i, dummy.matrix);
    }
    this.scene.add(keyMesh);

    // Active dossier folder under the stamp.
    this.activeFolder.position.set(0, 1.42, 0.85);
    const baseFolder = this.box(2.3, 0.12, 1.65, this.matCream, 0, 0, 0, this.activeFolder, 0.06);
    baseFolder.castShadow = true;
    const faceMat = new THREE.MeshStandardMaterial({ map: this.folderCanvas.texture, roughness: 0.75 });
    this.materials.add(faceMat);
    const faceGeo = new THREE.PlaneGeometry(2.22, (2.22 * 520) / 768);
    this.geometries.add(faceGeo);
    const face = new THREE.Mesh(faceGeo, faceMat);
    face.rotation.x = -Math.PI / 2;
    face.position.y = 0.07;
    this.activeFolder.add(face);
    this.scene.add(this.activeFolder);

    // Robot stamp column + arm + stamp head.
    this.box(0.55, 3.4, 0.55, this.matMetal, 0, 2.9, -0.85, this.scene, 0.08);
    this.box(0.48, 0.42, 2.4, this.matMetal, 0, 4.45, 0.05, this.scene, 0.08);
    this.box(1.2, 0.18, 1.2, this.matCyan, 0, 1.39, -0.85, this.scene, 0.04);

    this.stampHead.position.set(0, 3.15, 0.85);
    const housing = this.box(1.15, 0.62, 1.15, this.matCream, 0, 0.35, 0, this.stampHead, 0.14);
    housing.castShadow = true;
    this.box(0.8, 0.3, 0.8, this.matMetal, 0, 0.78, 0, this.stampHead, 0.06);
    this.box(1.3, 0.16, 1.3, this.stampPadMaterial, 0, 0.0, 0, this.stampHead, 0.03);
    this.cyl(0.14, 0.14, 1.5, this.matMetal, 0, 1.25, 0, this.stampHead, 14);
    this.scene.add(this.stampHead);

    // Desk coffee mug + steam.
    const mugMat = this.material(0xf07a4f, 0.45, 0.05);
    this.cyl(0.3, 0.26, 0.56, mugMat, -2.75, 1.58, 1.45, this.scene, 20);
    this.cyl(0.24, 0.24, 0.03, this.material(0x3c2114, 0.8, 0), -2.75, 1.87, 1.45, this.scene, 20);
    const handleGeo = new THREE.TorusGeometry(0.19, 0.045, 8, 16, Math.PI * 1.3);
    this.geometries.add(handleGeo);
    const handle = new THREE.Mesh(handleGeo, mugMat);
    handle.position.set(-3.05, 1.58, 1.45);
    handle.rotation.z = -Math.PI / 2;
    this.scene.add(handle);

    // Вентиляция у «кулера»: fire-частицы при выручке < 25 (задача 1.3). Строится один раз.
    const ventMat = this.material(0x2a3a48, 0.5, 0.3);
    this.box(1.6, 0.5, 0.9, ventMat, FIRE_VENT.x, 0.5, FIRE_VENT.z, this.scene, 0.08);
    this.box(1.7, 0.12, 1.0, this.matMetal, FIRE_VENT.x, 0.82, FIRE_VENT.z, this.scene, 0.03);

    // Stacks of paperwork and sticky notes.
    for (let i = 0; i < 6; i++) {
      this.box(0.95, 0.07, 1.2, i % 2 ? this.matCream : this.matAmber, 2.95 + (i % 2) * 0.04, 1.38 + i * 0.075, 0.4, this.scene, 0.015);
    }
    this.box(0.55, 0.04, 0.55, this.matAmber, -2.1, 1.37, 2.05, this.scene, 0.01).rotation.y = 0.25;
    // Кружка на пульте — косметика должности (4.2).
    this.cyl(0.14, 0.12, 0.26, this.matMug, -2.62, 1.42, 1.72, this.scene, 14);
  }

  private buildRobot(): void {
    // Аватар модератора в кресле (сидячая фигура перед пультом) — визуальная цель
    // для паники при низком SLA (задача 1.3). Строится один раз в конструкторе.
    this.chair.position.set(0, 0, 2.9);
    this.box(1.15, 0.14, 1.05, this.matChair, 0, 1.02, 0, this.chair, 0.06);
    this.box(1.1, 1.25, 0.16, this.matChair, 0, 1.72, -0.44, this.chair, 0.06);
    this.cyl(0.09, 0.09, 0.6, this.matMetal, 0, 0.62, 0, this.chair, 10);
    this.cyl(0.5, 0.5, 0.08, this.matMetal, 0, 0.32, 0, this.chair, 18);
    this.avatar.position.set(0, 1.06, 0.12);
    const torso = this.box(0.78, 0.9, 0.5, this.matCyan, 0, 0.5, 0, this.avatar, 0.16);
    torso.castShadow = true;
    this.box(0.52, 0.5, 0.46, this.matCream, 0, 1.16, 0.02, this.avatar, 0.14);
    for (const x of [-0.22, 0.22]) this.box(0.2, 0.62, 0.24, this.matInk, x, -0.12, 0.12, this.avatar, 0.06);
    this.chair.add(this.avatar);
    this.scene.add(this.chair);

    this.robot.position.set(-3.5, 3.3, -1.2);
    const body = this.box(1.4, 1.12, 0.9, this.matCream, 0, 0, 0, this.robot, 0.25);
    body.castShadow = true;
    this.box(1.12, 0.76, 0.08, this.matInk, 0, 0.05, 0.45, this.robot, 0.16);

    for (const x of [-0.25, 0.25]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), this.robotEyeMaterial);
      this.geometries.add(eye.geometry);
      eye.scale.set(1, 1.35, 0.55);
      eye.position.set(x, 0.14, 0.5);
      this.robot.add(eye);
      this.robotEyes.push(eye);
    }
    const mouth = this.box(0.34, 0.045, 0.04, this.robotEyeMaterial, 0, -0.16, 0.5, this.robot, 0.02);
    mouth.name = "mouth";

    // Side thrusters and antenna.
    for (const x of [-0.86, 0.86]) {
      this.cyl(0.2, 0.24, 0.5, this.matMetal, x, -0.08, 0, this.robot, 18);
      this.cyl(0.12, 0.12, 0.1, this.matCyan, x, -0.37, 0, this.robot, 16);
    }
    this.cyl(0.035, 0.035, 0.5, this.matMetal, 0, 0.78, 0, this.robot, 10);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), this.matAmber);
    this.geometries.add(bulb.geometry);
    bulb.position.set(0, 1.08, 0);
    this.robot.add(bulb);

    const haloGeo = new THREE.TorusGeometry(0.95, 0.045, 10, 36);
    this.geometries.add(haloGeo);
    const halo = new THREE.Mesh(haloGeo, this.matCyan);
    halo.rotation.x = Math.PI / 2;
    halo.position.y = -0.85;
    this.robot.add(halo);

    // Floating recommendation arrow above robot.
    const shaft = this.box(0.12, 0.5, 0.12, this.robotArrowMaterial, 0, 0, 0, this.robotArrow, 0.03);
    shaft.position.y = -0.15;
    const cone = new THREE.Mesh(this.cylGeo(0, 0.28, 0.45, 16), this.robotArrowMaterial);
    cone.position.y = 0.3;
    this.robotArrow.add(cone);
    const badge = this.cyl(0.44, 0.44, 0.08, this.matInk, 0, 0.08, -0.12, this.robotArrow, 24);
    badge.rotation.x = Math.PI / 2;
    this.robotArrow.position.set(0, 1.65, 0.15);
    this.robot.add(this.robotArrow);

    this.scene.add(this.robot);
  }

  private buildFlyingPool(): void {
    const geo = this.boxGeo(1.15, 0.06, 1.5, 0.03);
    for (let i = 0; i < 9; i++) {
      const group = new THREE.Group();
      const mesh = new THREE.Mesh(geo, this.flyingMaterials.keep);
      mesh.castShadow = true;
      group.add(mesh);
      group.position.set(0, -50, 0);
      this.scene.add(group);
      this.flying.push({ group, mesh, active: false, t: 0, delay: 0, duration: 0.62, sx: 0, sy: 0, sz: 0, tx: 0, ty: 0, tz: 0, spin: 0 });
    }
  }

  private buildParticles(): THREE.Points {
    for (let i = 0; i < this.particleCapacity; i++) {
      this.particlePositions[i * 3 + 1] = -100;
      this.particleLife[i] = 0;
    }
    this.particleGeometry.setAttribute("position", new THREE.BufferAttribute(this.particlePositions, 3));
    this.particleGeometry.setAttribute("color", new THREE.BufferAttribute(this.particleColors, 3));
    const mat = new THREE.PointsMaterial({ size: 0.16, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending });
    this.geometries.add(this.particleGeometry);
    this.materials.add(mat);
    const points = new THREE.Points(this.particleGeometry, mat);
    points.frustumCulled = false;
    this.scene.add(points);
    return points;
  }

  private buildSteam(): THREE.Points {
    for (let i = 0; i < 18; i++) {
      this.steamPositions[i * 3] = -2.75;
      this.steamPositions[i * 3 + 1] = 1.95 + i * 0.09;
      this.steamPositions[i * 3 + 2] = 1.45;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(this.steamPositions, 3));
    const mat = new THREE.PointsMaterial({ size: 0.11, color: 0xdff6ff, transparent: true, opacity: 0.38, depthWrite: false });
    this.geometries.add(geo);
    this.materials.add(mat);
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    this.scene.add(points);
    return points;
  }

  private handlePointerMove(e: PointerEvent): void {
    const rect = this.canvas.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ny = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    this.pointerNdc.set(nx, ny);
    this.pointerTarget.set(nx, ny);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.hitboxes, false);
    if (hits.length && this.currentPhase === "playing") {
      this.hoveredAction = hits[0].object.userData.action as Decision;
      this.canvas.style.cursor = "pointer";
    } else {
      this.hoveredAction = null;
      this.canvas.style.cursor = "default";
    }
  }

  setHoverDecision(action: Decision | null): void {
    this.hoveredAction = action;
  }

  setPointerFromWindow(clientX: number, clientY: number): void {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    this.pointerTarget.set((clientX / w) * 2 - 1, -((clientY / h) * 2 - 1));
  }

  syncState(phase: Phase, current: CaseInstance | null, day: number, metrics: { safety: number; trust: number; revenue: number }, eventType: EventType | null): void {
    this.currentPhase = phase;
    this.currentDay = day;
    this.minMetric = Math.min(metrics.safety, metrics.trust, metrics.revenue);
    this.revenueMetric = metrics.revenue;
    this.primeTime = eventType === "prime_time";
    const glitch = eventType === "ai_glitch";
    if (glitch !== this.aiGlitch) {
      this.aiGlitch = glitch;
      this.robotEyeMaterial.color.set(glitch ? 0xc58cff : 0x4dd6e5);
      this.robotEyeMaterial.emissive.set(glitch ? 0xc58cff : 0x4dd6e5);
    }
    if (current) {
      this.aiAction = current.aiAction;
      const stamp: Decision | "timeout" | null =
        this.stampAnim >= 0 && this.feedbackStamp ? this.feedbackStamp : null;
      this.folderCanvas.drawCase(current, stamp);
      this.robotArrowMaterial.color.set(actionNumber(current.aiAction));
      this.robotArrowMaterial.emissive.set(actionNumber(current.aiAction));
    } else {
      this.folderCanvas.drawIdle();
    }
    // Счётчики комедии: удаляем за смену (шредер), эскалации за смену (пневмотруба)
    // приходят из модели через syncComedy(); здесь обновляем только SLA.
    if (current) {
      this.slaLeft = current.slaLeft;
    } else {
      this.slaLeft = 0;
    }
  }

  /**
   * Вызывается из boot при смене счёта decisions за смену. Если счётчик пересёк
   * кратно-комический порог — запускаем эффект с учётом кулдаунов и качества.
   */
  syncComedy(dayRemovals: number, dayEscalations: number): void {
    const prevRemovals = this.dayRemovals;
    const prevEscalations = this.dayEscalations;
    this.dayRemovals = Math.max(0, Math.min(99, dayRemovals));
    this.dayEscalations = Math.max(0, Math.min(99, dayEscalations));

    if (this.lowQuality) return;

    // Каждое 10-е удаление → шредер дымит следующие N секунд.
    const crossedRemoval =
      this.dayRemovals > 0 &&
      this.dayRemovals % COMEDY.SHRED_EVERY_REMOVALS === 0 &&
      this.dayRemovals !== prevRemovals;
    if (crossedRemoval && this.worldTime - this.lastShredAt >= COMEDY.SHRED_SMOKE_COOLDOWN) {
      this.lastShredAt = this.worldTime;
      this.shredSmokeTime = COMEDY.SHRED_SMOKE_TIME;
      // Дымим сразу из пула частиц (шредер слева от стола).
      const spec = CHUTE_POSITIONS.remove;
      this.spawnBurst(spec.x, 1.7, spec.z, SHRED_SMOKE_HEX, 14, 1.4);
    }

    // Каждая 5-я эскалация → пневмотруба выстреливает папкой в камеру.
    const crossedEscalation =
      this.dayEscalations > 0 &&
      this.dayEscalations % COMEDY.PNEUMO_EVERY_ESCALATIONS === 0 &&
      this.dayEscalations !== prevEscalations;
    if (crossedEscalation && this.worldTime - this.lastPneumoAt >= COMEDY.PNEUMO_COOLDOWN) {
      this.lastPneumoAt = this.worldTime;
      this.pneumoShot();
    }
  }

  /** Выстрел папки из пневмотрубы в камеру: папка из пула + дёргание камеры. */
  private pneumoShot(): void {
    const slot = this.flying[this.flyingCursor];
    this.flyingCursor = (this.flyingCursor + 1) % this.flying.length;
    slot.active = true;
    slot.t = 0;
    slot.delay = 0;
    slot.duration = 0.42;
    const chute = CHUTE_POSITIONS.escalate;
    slot.sx = chute.x;
    slot.sy = 2.4;
    slot.sz = chute.z;
    slot.tx = 0;
    slot.ty = 1.2;
    slot.tz = this.camera.position.z - 2.2;
    slot.spin = 7.5;
    slot.mesh.material = this.flyingMaterials.escalate;
    slot.group.position.set(slot.sx, slot.sy, slot.sz);
    slot.group.scale.setScalar(1.15);
    // Камера дёргается резким коротким shake.
    this.shake = Math.max(this.shake, 0.22);
    this.cameraPunch = 0.9;
  }

  /** Качество кадра: авто-деградация при долгом просадке fps (путь QUALITY.PARTICLES_LOW). */
  /**
   * Косметика офиса по должности (4.2): цвет стен, кресла и кружки.
   * Вызывается из boot при смене должности; материалы переиспользуются.
   */
  applyOfficeCosmetics(colors: { wall: number; chair: number; mug: number }): void {
    this.matWall.color.set(colors.wall);
    this.matChair.color.set(colors.chair);
    this.matMug.color.set(colors.mug);
  }

  setLowQuality(low: boolean): void {
    if (this.lowQuality === low) return;
    this.lowQuality = low;
    if (low) {
      this.shredSmokeTime = 0;
      this.chairTwitch = 0;
      this.robotTwitch = 0;
    }
  }

  private feedbackStamp: Decision | "timeout" | null = null;

  triggerDecision(decision: Decision, correct: boolean, current: CaseInstance | null, isTimeout = false): void {
    this.stampAnim = 0;
    this.feedbackStamp = isTimeout ? "timeout" : decision;
    this.lastStampColor = actionHex(decision);
    this.stampPadMaterial.color.set(this.lastStampColor);
    this.stampPadMaterial.emissive.set(this.lastStampColor);
    this.chutes[decision].flash = 1;
    if (current) this.folderCanvas.drawCase(current, this.feedbackStamp);

    const chute = CHUTE_POSITIONS[decision];
    this.spawnBurst(this.stampHead.position.x, 1.65, 0.85, this.lastStampColor, correct ? 24 : 18, correct ? 3.4 : 2.5);
    if (correct) {
      this.launchCard(decision, chute);
      this.robotReaction = 0.65;
      this.robotReactionGood = true;
      this.shake = Math.max(this.shake, 0.11);
    } else {
      this.shake = 0.28;
      this.robotReaction = 0.8;
      this.robotReactionGood = false;
      this.spawnBurst(0, 2.4, 0.85, SCENE_COLORS.coral, 22, 3.2);
    }
  }

  triggerEffectBurst(color: string, count = 26): void {
    this.spawnBurst(0, 3.2, -1, color, count, 4.2);
  }

  celebrate(): void {
    this.celebrateTime = 4.5;
    this.spawnBurst(0, 5, -2, SCENE_COLORS.mint, 60, 5.5);
    this.spawnBurst(-3, 4, -1, SCENE_COLORS.amber, 50, 5);
    this.spawnBurst(3, 4, -1, SCENE_COLORS.cyan, 50, 5);
  }

  private launchCard(action: Decision, target: { x: number; y: number; z: number }): void {
    const slot = this.flying[this.flyingCursor];
    this.flyingCursor = (this.flyingCursor + 1) % this.flying.length;
    slot.active = true;
    slot.t = 0;
    slot.delay = 0.12;
    slot.duration = 0.58;
    slot.sx = this.stampHead.position.x * 0.4;
    slot.sy = 1.6;
    slot.sz = 0.85;
    slot.tx = target.x;
    slot.ty = action === "escalate" ? 3.6 : 2.2;
    slot.tz = target.z;
    slot.spin = (this.flyingCursor % 2 ? 1 : -1) * 5.2;
    slot.mesh.material = this.flyingMaterials[action];
    slot.group.position.set(slot.sx, slot.sy, slot.sz);
    slot.group.scale.setScalar(1);
  }

  private spawnBurst(x: number, y: number, z: number, hex: string, count: number, speed: number): void {
    // Плотность частиц следует за уровнем качества (QUALITY.PARTICLES_*): в low-тире
    // эмиссия урезается, чтобы не раздувать бюджет кадра на слабых устройствах.
    const budget = this.lowQuality ? Math.ceil(count * 0.4) : count;
    if (budget <= 0) return;
    const color = new THREE.Color(hex);
    for (let n = 0; n < budget; n++) {
      const i = this.particleCursor;
      this.particleCursor = (this.particleCursor + 1) % this.particleCapacity;
      const angle = (n / budget) * Math.PI * 2 + this.worldTime;
      const radial = speed * (0.45 + ((n * 37) % 10) * 0.05);
      this.particlePositions[i * 3] = x;
      this.particlePositions[i * 3 + 1] = y;
      this.particlePositions[i * 3 + 2] = z;
      this.particleVelocities[i * 3] = Math.cos(angle) * radial;
      this.particleVelocities[i * 3 + 1] = 1.8 + ((n * 13) % 12) * 0.24;
      this.particleVelocities[i * 3 + 2] = Math.sin(angle) * radial;
      this.particleColors[i * 3] = color.r;
      this.particleColors[i * 3 + 1] = color.g;
      this.particleColors[i * 3 + 2] = color.b;
      this.particleLife[i] = 0.7 + ((n * 11) % 10) * 0.05;
    }
  }

  update(dt: number, keyMoveX: number, keyMoveZ: number): void {
    const dtClamped = Math.min(dt, 0.05);
    this.worldTime += dtClamped;

    // Smooth camera pointer follow (direction intuitive: mouse right → look slightly right).
    this.pointerSmooth.lerp(this.pointerTarget, 0.06);

    // Belt and ambient conveyor queue.
    const beltSpeed = this.currentPhase === "playing" ? (this.primeTime ? 0.85 : 0.38) + this.currentDay * 0.025 : 0.22;
    this.beltTexture.offset.x -= dtClamped * beltSpeed;
    for (let i = 0; i < this.parcels.length; i++) {
      const p = this.parcels[i];
      p.position.x += dtClamped * beltSpeed * 2.1;
      if (p.position.x > 11.5) p.position.x = -11.5;
      p.position.y = 1.36 + Math.sin(this.worldTime * 3 + i) * 0.012;
    }

    // Keyboard/manual probe offsets; decay smoothly back to center when keys are released.
    this.manualOffsetX += keyMoveX * dtClamped * 5.2;
    this.manualOffsetZ += keyMoveZ * dtClamped * 5.2;
    if (Math.abs(keyMoveX) < 0.01) this.manualOffsetX *= Math.max(0, 1 - dtClamped * 2.2);
    if (Math.abs(keyMoveZ) < 0.01) this.manualOffsetZ *= Math.max(0, 1 - dtClamped * 2.2);
    this.manualOffsetX = Math.max(-3.1, Math.min(3.1, this.manualOffsetX));
    this.manualOffsetZ = Math.max(-3.6, Math.min(1.3, this.manualOffsetZ));

    // Hover target for mechanical stamp arm.
    const hoverAction = this.hoveredAction && this.currentPhase === "playing" ? this.hoveredAction : null;
    const targetX = hoverAction ? CHUTE_POSITIONS[hoverAction].x * 0.25 : this.pointerSmooth.x * 0.6;
    const targetZ = hoverAction === "escalate" ? -0.9 : hoverAction === "remove" ? 1.1 : hoverAction === "keep" ? 1.1 : 0.85;

    let stampY = 3.15 + Math.sin(this.worldTime * 2.2) * 0.06;
    if (this.stampAnim >= 0) {
      this.stampAnim += dtClamped / 0.34;
      if (this.stampAnim >= 1) {
        this.stampAnim = -1;
        this.feedbackStamp = null;
        this.stampPadMaterial.color.set(0x4dd6e5);
        this.stampPadMaterial.emissive.set(0x167b89);
      } else {
        const t = this.stampAnim;
        const press = t < 0.3 ? t / 0.3 : t < 0.5 ? 1 : 1 - (t - 0.5) / 0.5;
        stampY = 3.15 - press * 1.35;
      }
    }

    const baseX = this.manualOffsetX !== 0 ? this.manualOffsetX : targetX;
    const baseZ = this.manualOffsetZ !== 0 ? 0.85 + this.manualOffsetZ : targetZ;
    this.stampHead.position.x += (baseX - this.stampHead.position.x) * Math.min(1, dtClamped * 14);
    this.stampHead.position.z += (baseZ - this.stampHead.position.z) * Math.min(1, dtClamped * 14);
    this.stampHead.position.y = stampY;

    // Robot hover, reactions and expressive eyes.
    const jump = this.robotReaction > 0 ? Math.sin((this.robotReaction / 0.8) * Math.PI * 3) * 0.16 : 0;
    if (this.robotReaction > 0) this.robotReaction = Math.max(0, this.robotReaction - dtClamped);
    const portraitRobotX = this.isPortrait ? -2.15 : -3.5;
    this.robot.position.x += (portraitRobotX - this.robot.position.x) * Math.min(1, dtClamped * 5);
    this.robot.position.y = (this.isPortrait ? 3.65 : 3.3) + Math.sin(this.worldTime * 2.4) * 0.13 + jump + this.robotJitter;
    this.robot.position.x += this.robotJitter * 0.6;
    const glitchTilt = this.aiGlitch ? Math.sin(this.worldTime * 17) * 0.18 : Math.sin(this.worldTime * 1.4) * 0.05;
    this.robot.rotation.z = glitchTilt + (this.robotReaction > 0 && !this.robotReactionGood ? Math.sin(this.worldTime * 30) * 0.18 : 0);
    this.robot.rotation.y = Math.sin(this.worldTime * 0.9) * 0.12 + this.pointerSmooth.x * 0.16;

    // Blink every ~3.7s.
    const blinkPhase = this.worldTime % 3.7;
    const eyeScale = blinkPhase > 3.56 ? 0.14 : this.aiGlitch && Math.sin(this.worldTime * 26) > 0.6 ? 0.3 : 1.35;
    for (const eye of this.robotEyes) eye.scale.y = eyeScale;

    if (this.currentPhase === "playing") {
      this.robotArrow.visible = true;
      if (this.aiGlitch) {
        this.robotArrow.rotation.z += dtClamped * 8;
      } else {
        const targetRot = this.aiAction === "remove" ? Math.PI / 2 : this.aiAction === "keep" ? -Math.PI / 2 : 0;
        this.robotArrow.rotation.z += (targetRot - this.robotArrow.rotation.z) * Math.min(1, dtClamped * 14);
      }
    } else {
      this.robotArrow.visible = false;
    }

    // Chute rings, hover pulse and flashes.
    for (const action of ["remove", "escalate", "keep"] as Decision[]) {
      const c = this.chutes[action];
      if (c.flash > 0) c.flash = Math.max(0, c.flash - dtClamped * 2.8);
      const hovered = hoverAction === action ? 1 : 0;
      c.accentMaterial.emissiveIntensity = 0.5 + c.flash * 1.6 + hovered * 0.6 + Math.sin(this.worldTime * 3) * 0.08;
      const s = 1 + hovered * 0.12 + c.flash * 0.18 + Math.sin(this.worldTime * 2.4) * 0.025;
      c.ring.scale.setScalar(s);
      c.group.position.y = c.flash * 0.1;
    }

    // Flying stamped cards along parabolic trajectories.
    for (const f of this.flying) {
      if (!f.active) continue;
      if (f.delay > 0) {
        f.delay -= dtClamped;
        continue;
      }
      f.t += dtClamped / f.duration;
      const t = Math.min(1, f.t);
      const ease = 1 - (1 - t) * (1 - t);
      f.group.position.set(
        f.sx + (f.tx - f.sx) * ease,
        f.sy + (f.ty - f.sy) * ease + Math.sin(t * Math.PI) * 2.4,
        f.sz + (f.tz - f.sz) * ease,
      );
      f.group.rotation.set(t * 4, t * f.spin, t * 1.6);
      if (t >= 1) {
        f.active = false;
        f.group.position.y = -50;
        this.spawnBurst(f.tx, f.ty, f.tz, actionHex(this.decisionFromColor(f.mesh.material as THREE.Material)), 8, 1.8);
      }
    }

    // Выручка на исходе → fire-частицы у кулера (не чаще раза в FIRE_COOLDOWN).
    if (
      !this.lowQuality &&
      this.currentPhase === "playing" &&
      this.revenueMetric < COMEDY.FIRE_REVENUE_BELOW &&
      this.worldTime - this.lastFireAt >= COMEDY.FIRE_COOLDOWN
    ) {
      this.lastFireAt = this.worldTime;
      this.spawnBurst(FIRE_VENT.x, FIRE_VENT.y, FIRE_VENT.z, FIRE_HEX, 10, 1.6);
    }

    // SLA в последних секундах → аватар/кресло visibly дёргаются.
    const slaPanic =
      this.currentPhase === "playing" &&
      this.slaLeft > 0 &&
      this.slaLeft <= COMEDY.PANIC_SLA_BELOW;
    if (!this.lowQuality && slaPanic && this.worldTime - this.lastPanicAt >= COMEDY.PANIC_COOLDOWN) {
      this.lastPanicAt = this.worldTime;
      this.chairTwitch = 1.2;
      this.robotTwitch = 1.2;
    }
    if (this.chairTwitch > 0) {
      this.chairTwitch = Math.max(0, this.chairTwitch - dtClamped);
      const t = this.chairTwitch;
      this.chair.rotation.z = Math.sin(this.worldTime * 41) * 0.05 * t;
      this.chair.position.y = Math.abs(Math.sin(this.worldTime * 33)) * 0.06 * t;
      this.avatar.rotation.z = Math.sin(this.worldTime * 37) * 0.1 * t;
      this.avatar.position.y = 1.06 + Math.abs(Math.sin(this.worldTime * 29)) * 0.12 * t;
    } else if (this.chair.rotation.z !== 0 || this.avatar.position.y !== 1.06) {
      this.chair.rotation.z = 0;
      this.chair.position.y = 0;
      this.avatar.rotation.z = 0;
      this.avatar.position.y = 1.06;
    }
    if (this.robotTwitch > 0) {
      this.robotTwitch = Math.max(0, this.robotTwitch - dtClamped);
      this.robotJitter = Math.sin(this.worldTime * 45) * 0.14 * (this.robotTwitch / 1.2);
    } else {
      this.robotJitter = 0;
    }
    if (this.shredSmokeTime > 0 && !this.lowQuality) {
      this.shredSmokeTime = Math.max(0, this.shredSmokeTime - dtClamped);
      // Дым из шредера: не чаще ~6 раз в секунду, из того же пула частиц.
      if (Math.floor(this.shredSmokeTime * 6) !== Math.floor((this.shredSmokeTime + dtClamped) * 6)) {
        const spec = CHUTE_POSITIONS.remove;
        this.spawnBurst(spec.x + Math.sin(this.worldTime * 7) * 0.4, 1.8, spec.z, SHRED_SMOKE_HEX, 3, 0.9);
      }
    }

    // Particles.
    for (let i = 0; i < this.particleCapacity; i++) {
      if (this.particleLife[i] <= 0) continue;
      this.particleLife[i] -= dtClamped;
      const idx = i * 3;
      this.particleVelocities[idx + 1] -= dtClamped * 7.5;
      this.particlePositions[idx] += this.particleVelocities[idx] * dtClamped;
      this.particlePositions[idx + 1] += this.particleVelocities[idx + 1] * dtClamped;
      this.particlePositions[idx + 2] += this.particleVelocities[idx + 2] * dtClamped;
      if (this.particleLife[i] <= 0) this.particlePositions[idx + 1] = -100;
    }
    (this.particleGeometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.particleGeometry.attributes.color as THREE.BufferAttribute).needsUpdate = true;

    // Coffee steam.
    for (let i = 0; i < 18; i++) {
      const y = 1.92 + ((this.worldTime * 0.55 + i * 0.085) % 1.6);
      this.steamPositions[i * 3] = -2.75 + Math.sin(this.worldTime * 2 + i) * 0.12;
      this.steamPositions[i * 3 + 1] = y;
      this.steamPositions[i * 3 + 2] = 1.45 + Math.cos(this.worldTime * 1.6 + i) * 0.08;
    }
    (this.steamPoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;

    // Giant corporate eye tracks stamp and turns red under danger.
    if (this.eyePupil) {
      this.eyePupil.position.x = this.stampHead.position.x * 0.15;
      this.eyePupil.position.y = -this.manualOffsetZ * 0.05;
    }
    if (this.eyeRingMaterial) {
      const danger = this.minMetric < 30 ? 1 : 0;
      const pulse = danger ? (Math.sin(this.worldTime * 9) * 0.5 + 0.5) * 1.4 : 0;
      this.eyeRingMaterial.color.setHex(danger ? 0xff5f64 : 0x4dd6e5);
      this.eyeRingMaterial.emissive.setHex(danger ? 0xff5f64 : 0x4dd6e5);
      this.eyeRingMaterial.emissiveIntensity = 1.1 + pulse;
    }

    if (this.celebrateTime > 0) {
      this.celebrateTime -= dtClamped;
      if (Math.floor(this.celebrateTime * 5) !== Math.floor((this.celebrateTime + dtClamped) * 5)) {
        const side = Math.sin(this.celebrateTime * 23) * 4;
        this.spawnBurst(side, 5, -1.5, actionHex(side > 0 ? "keep" : "escalate"), 24, 4.5);
      }
    }
  }



  private decisionFromColor(mat: THREE.Material): Decision {
    if (mat === this.flyingMaterials.remove) return "remove";
    if (mat === this.flyingMaterials.escalate) return "escalate";
    return "keep";
  }

  render(): void {
    const now = performance.now();
    if (this.lastRenderTime > 0) {
      const dt = (now - this.lastRenderTime) / 1000;
      if (dt > 0 && dt < 0.25) this.fps = this.fps * 0.94 + (1 / dt) * 0.06;
    }
    this.lastRenderTime = now;

    if (this.shake > 0) this.shake = Math.max(0, this.shake - 0.016);
    // Резкий «панч» камеры от выстрела пневмотрубы затухает за ~0.4 с.
    if (this.cameraPunch > 0) this.cameraPunch = Math.max(0, this.cameraPunch - 0.05);
    const shakeX = Math.sin(this.worldTime * 71) * this.shake * 0.4 + Math.sin(this.worldTime * 97) * this.cameraPunch * 0.35;
    const shakeY = Math.cos(this.worldTime * 83) * this.shake * 0.4 + Math.cos(this.worldTime * 89) * this.cameraPunch * 0.3;

    if (this.isPortrait) {
      this.camera.position.set(this.pointerSmooth.x * 0.35 + shakeX, 14.2 + shakeY, 16.8);
      this.camera.lookAt(this.pointerSmooth.x * 0.2, 0.5, -1.4);
    } else {
      this.camera.position.set(this.pointerSmooth.x * 0.65 + shakeX, 9.2 + this.pointerSmooth.y * 0.25 + shakeY, 12.1);
      this.camera.lookAt(this.pointerSmooth.x * 0.35, 1.2, -0.85);
    }

    this.renderer.render(this.scene, this.camera);
  }

  resize(): void {
    const width = Math.max(1, window.innerWidth);
    const height = Math.max(1, window.innerHeight);
    this.isPortrait = width < 760 && height > width;
    const dprCap = this.isPortrait ? 1.5 : 1.75;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.fov = this.isPortrait ? 54 : width < 1024 ? 48 : 43;
    this.camera.updateProjectionMatrix();

    // Keep outer chutes readable on portrait screens.
    const sideX = this.isPortrait ? 4.55 : width < 1200 ? 5.3 : 4.45;
    this.chutes.remove.group.position.x = -sideX;
    this.chutes.keep.group.position.x = sideX;
    this.chutes.escalate.group.position.z = this.isPortrait ? -4.5 : -5.3;
    CHUTE_POSITIONS.remove.x = -sideX;
    CHUTE_POSITIONS.keep.x = sideX;
    CHUTE_POSITIONS.escalate.z = this.isPortrait ? -4.5 : -5.3;
  }

  getStats(): { fps: number; calls: number; triangles: number; gpuRenderer: string } {
    return {
      fps: Math.round(this.fps * 10) / 10,
      calls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      gpuRenderer: this.gpuRenderer,
    };
  }

  getProbe(): { x: number; y: number; z: number } {
    return { x: this.stampHead.position.x, y: this.stampHead.position.y, z: this.stampHead.position.z };
  }

  getChuteScreenPositions(): Record<Decision, { x: number; y: number }> {
    const rect = this.canvas.getBoundingClientRect();
    const v = new THREE.Vector3();
    const out = {} as Record<Decision, { x: number; y: number }>;
    for (const action of ["remove", "keep", "escalate"] as Decision[]) {
      v.set(0, 2.2, 0);
      this.chutes[action].group.localToWorld(v);
      v.project(this.camera);
      out[action] = {
        x: Math.round(rect.left + ((v.x + 1) / 2) * rect.width),
        y: Math.round(rect.top + ((1 - v.y) / 2) * rect.height),
      };
    }
    return out;
  }

  dispose(): void {
    this.canvas.removeEventListener("pointermove", this.boundPointerMove);
    this.canvas.removeEventListener("pointerdown", this.boundPointerDown);
    this.canvas.removeEventListener("pointerup", this.boundPointerUp);
    this.canvas.removeEventListener("pointerleave", this.boundPointerLeave);
    this.onPickAction = null;
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    for (const t of this.textures) t.dispose();
    this.folderCanvas.dispose();
    this.scene.clear();
    this.renderer.dispose();
  }
}
