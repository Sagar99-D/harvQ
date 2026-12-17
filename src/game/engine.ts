import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { soundEngine } from './audio';
import {
  createCornStalkGeometry,
  createHarvesterTruck,
  createMeadowBackdrop,
  HarvesterTruckRig,
} from './models';
import { FieldSpec, GamePhase, HudSnapshot, JoystickInput } from './types';

// Reusable module-level math objects (zero GC in render loop)
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();

const FIELD_NAMES = [
  'Sunny Hollow',
  'Golden Acre',
  'Prairie Bend',
  'Amber Valley',
  'Grand Horizon',
  'Endless Meadow',
];

function getFieldSpec(level: number): FieldSpec {
  const halfSize = Math.min(82, 29 + (level - 1) * 9);
  return {
    level,
    name: FIELD_NAMES[(level - 1) % FIELD_NAMES.length],
    halfWidth: halfSize,
    halfDepth: halfSize,
    spacing: 1.32,
  };
}

interface Particle3D {
  active: boolean;
  kind: 'leaf' | 'kernel' | 'dust';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  vrx: number;
  vry: number;
  scale: number;
  life: number;
  maxLife: number;
}

export class HarvestDrive3DEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sunLight: THREE.DirectionalLight;
  private isSoftwareGl: boolean;

  private truckRig: HarvesterTruckRig;
  private meadowBackdrop: { clouds: THREE.Group[]; dispose: () => void };

  // Field & Instanced Corn
  private fieldSpec: FieldSpec = getFieldSpec(1);
  private fieldGroundMesh: THREE.Mesh | null = null;
  private fieldCanvas: HTMLCanvasElement;
  private fieldCtx: CanvasRenderingContext2D;
  private fieldTexture: THREE.CanvasTexture;
  private fieldTexDirty = false;

  private stalkGeo: THREE.BufferGeometry;
  private stalkMat: THREE.MeshStandardMaterial;
  private windTimeUniform = { value: 0 };
  private cornMesh: THREE.InstancedMesh | null = null;

  private cols = 0;
  private rows = 0;
  private stalkX = new Float32Array(0);
  private stalkZ = new Float32Array(0);
  private stalkAlive = new Uint8Array(0);
  private totalStalks = 0;
  private harvestedCount = 0;

  // 3D Particle Pool (InstancedMesh)
  private particleCount = 260;
  private particles: Particle3D[] = [];
  private particleGeo: THREE.BoxGeometry;
  private particleMat: THREE.MeshStandardMaterial;
  private particleMesh: THREE.InstancedMesh;

  // Last-stalks beacon helper
  private beaconMesh: THREE.Mesh;

  // Simulation state
  private phase: GamePhase = 'TITLE';
  private level = 1;
  private elapsed = 0;
  private reducedMotion = false;

  private truck = {
    x: 0,
    z: 34,
    yaw: 0,
    speed: 0,
    steerVisual: 0,
    rollVisual: 0,
    pitchVisual: 0,
    wheelSpin: 0,
    reelSpin: 0,
    lastTrackX: 0,
    lastTrackZ: 34,
  };

  private camPos = new THREE.Vector3(0, 9, 48);
  private camLook = new THREE.Vector3(0, 1.5, 25);

  // Input
  private keys = new Set<string>();
  private joystick: JoystickInput = { active: false, dx: 0, dy: 0 };

  // Loop
  private frameId = 0;
  private lastTimeMs = 0;
  private lastHudMs = 0;
  private disposed = false;
  private onHudUpdate: (snap: HudSnapshot) => void;

  constructor(
    container: HTMLElement,
    onHudUpdate: (snap: HudSnapshot) => void,
    initialMuted = false
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    soundEngine.setMuted(initialMuted);

    // 1. Software WebGL detection per Three.js skill
    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    // 2. WebGLRenderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // 3. Scene, Camera & Environment Map
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9be2ff);
    this.scene.fog = new THREE.FogExp2(0xbae6fd, 0.0044);

    const aspect = (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(54, aspect, 0.25, 450);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // 4. Studio Outdoor Daylight Rig
    const hemi = new THREE.HemisphereLight(0x9be2ff, 0x628b30, 0.78);
    this.scene.add(hemi);

    this.sunLight = new THREE.DirectionalLight(0xfff4d6, 1.9);
    this.sunLight.position.set(28, 44, 22);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 135;
    const d = 34;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // 5. Sky Dome, Distant Hills & Clouds
    this.meadowBackdrop = createMeadowBackdrop(this.scene);

    // 6. Field Soil Canvas Texture
    this.fieldCanvas = document.createElement('canvas');
    this.fieldCanvas.width = 1024;
    this.fieldCanvas.height = 1024;
    this.fieldCtx = this.fieldCanvas.getContext('2d')!;
    this.fieldTexture = new THREE.CanvasTexture(this.fieldCanvas);
    this.fieldTexture.colorSpace = THREE.SRGBColorSpace;
    this.fieldTexture.anisotropy = this.renderer.capabilities.getMaxAnisotropy();

    // 7. Corn Stalk Geometry & Wind-Sway PBR Material
    this.stalkGeo = createCornStalkGeometry();
    this.stalkMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.72,
      metalness: 0.02,
    });
    this.stalkMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.windTimeUniform;
      shader.vertexShader = `uniform float uTime;\n${shader.vertexShader}`.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vec4 instPos = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
         float swayFactor = clamp(position.y / 2.5, 0.0, 1.0);
         float wave = sin(uTime * 2.1 + instPos.x * 0.22 + instPos.z * 0.18);
         transformed.x += wave * swayFactor * swayFactor * 0.18;
         transformed.z += cos(uTime * 1.6 + instPos.z * 0.2) * swayFactor * swayFactor * 0.1;`
      );
    };

    // 8. Red Harvesting Truck
    this.truckRig = createHarvesterTruck();
    this.scene.add(this.truckRig.root);

    // 9. Instanced 3D Particle Pool
    this.particleGeo = new THREE.BoxGeometry(0.24, 0.24, 0.24);
    this.particleMat = new THREE.MeshStandardMaterial({
      roughness: 0.6,
      metalness: 0.05,
    });
    this.particleMesh = new THREE.InstancedMesh(this.particleGeo, this.particleMat, this.particleCount);
    this.particleMesh.frustumCulled = false;
    this.scene.add(this.particleMesh);

    for (let i = 0; i < this.particleCount; i++) {
      this.particles.push({
        active: false,
        kind: 'leaf',
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        rz: 0,
        vrx: 0,
        vry: 0,
        scale: 0,
        life: 0,
        maxLife: 1,
      });
      _mat4.makeScale(0, 0, 0);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, _color.setHex(0xfacc15));
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;

    // 10. Subtle Beacon for Final Few Stalks
    const beaconGeo = new THREE.CylinderGeometry(0.32, 0.55, 7, 12, 1, true);
    beaconGeo.translate(0, 3.5, 0);
    const beaconMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.beaconMesh = new THREE.Mesh(beaconGeo, beaconMat);
    this.beaconMesh.visible = false;
    this.scene.add(this.beaconMesh);

    // 11. Build Level 1 & Compile Shaders
    this.buildLevel(1);
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.emitHud(true);
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    soundEngine.updateEngine(false, 0, 0);

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);

    if (this.cornMesh) {
      this.scene.remove(this.cornMesh);
      this.cornMesh.dispose();
    }
    if (this.fieldGroundMesh) {
      this.scene.remove(this.fieldGroundMesh);
      this.fieldGroundMesh.geometry.dispose();
      (this.fieldGroundMesh.material as THREE.Material).dispose();
    }

    this.stalkGeo.dispose();
    this.stalkMat.dispose();
    this.fieldTexture.dispose();
    this.particleGeo.dispose();
    this.particleMat.dispose();
    this.particleMesh.dispose();
    this.beaconMesh.geometry.dispose();
    (this.beaconMesh.material as THREE.Material).dispose();
    this.meadowBackdrop.dispose();
    this.renderer.dispose();

    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }

  private handleResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    if (w <= 0 || h <= 0) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight' ||
      e.code === 'Space'
    ) {
      if (this.phase === 'PLAYING') e.preventDefault();
    }
    this.keys.add(e.code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handleBlur = (): void => {
    this.keys.clear();
    this.joystick = { active: false, dx: 0, dy: 0 };
  };

  public setJoystick(input: JoystickInput): void {
    this.joystick = input;
  }

  public startGame(): void {
    soundEngine.unlock();
    this.phase = 'PLAYING';
    this.emitHud(true);
  }

  public nextLevel(): void {
    soundEngine.unlock();
    this.level += 1;
    this.buildLevel(this.level);
    this.phase = 'PLAYING';
    this.emitHud(true);
  }

  public restartLevel(): void {
    soundEngine.unlock();
    this.buildLevel(this.level);
    this.phase = 'PLAYING';
    this.emitHud(true);
  }

  public setPhase(next: GamePhase): void {
    this.phase = next;
    if (next !== 'PLAYING') {
      this.keys.clear();
      this.joystick = { active: false, dx: 0, dy: 0 };
      soundEngine.updateEngine(false, 0, 0);
    }
    this.emitHud(true);
  }

  public toggleMute(): boolean {
    const next = !soundEngine.isMuted();
    soundEngine.setMuted(next);
    this.emitHud(true);
    return next;
  }

  public getSnapshot(): HudSnapshot {
    const pct =
      this.totalStalks > 0
        ? Math.min(100, Math.floor((this.harvestedCount / this.totalStalks) * 100))
        : 0;
    return {
      phase: this.phase,
      level: this.level,
      fieldName: this.fieldSpec.name,
      harvestedCount: this.harvestedCount,
      totalStalks: this.totalStalks,
      progressPct: this.harvestedCount >= this.totalStalks ? 100 : pct,
      muted: soundEngine.isMuted(),
      speedMph: Math.round(Math.abs(this.truck.speed) * 1.4),
    };
  }

  private emitHud(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastHudMs < 75) return;
    this.lastHudMs = now;
    this.onHudUpdate(this.getSnapshot());
  }

  private buildLevel(levelNum: number): void {
    this.level = levelNum;
    this.fieldSpec = getFieldSpec(levelNum);
    const { halfWidth, halfDepth, spacing } = this.fieldSpec;

    // 1. Rebuild Field Soil Ground Plane + Striped Furrow Texture
    if (this.fieldGroundMesh) {
      this.scene.remove(this.fieldGroundMesh);
      this.fieldGroundMesh.geometry.dispose();
      (this.fieldGroundMesh.material as THREE.Material).dispose();
    }

    const totalW = halfWidth * 2 + 12;
    const totalD = halfDepth * 2 + 16;
    this.paintFreshFieldSoil();

    const groundGeo = new THREE.PlaneGeometry(totalW, totalD);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = new THREE.MeshStandardMaterial({
      map: this.fieldTexture,
      roughness: 0.94,
      metalness: 0,
    });
    this.fieldGroundMesh = new THREE.Mesh(groundGeo, groundMat);
    this.fieldGroundMesh.position.set(0, 0.0, 2);
    this.fieldGroundMesh.receiveShadow = true;
    this.scene.add(this.fieldGroundMesh);

    // 2. Spawn Truck just in front of the southern edge looking into the field (-Z)
    this.truck.x = 0;
    this.truck.z = halfDepth + 4.5;
    this.truck.yaw = 0;
    this.truck.speed = 0;
    this.truck.steerVisual = 0;
    this.truck.rollVisual = 0;
    this.truck.pitchVisual = 0;
    this.truck.lastTrackX = this.truck.x;
    this.truck.lastTrackZ = this.truck.z;

    this.truckRig.root.position.set(this.truck.x, 0, this.truck.z);
    this.truckRig.root.rotation.y = this.truck.yaw;
    this.camPos.set(this.truck.x, 8.2, this.truck.z + 13.5);
    this.camLook.set(this.truck.x, 1.5, this.truck.z - 5);

    // 3. Populate Instanced Corn Stalks across the field
    if (this.cornMesh) {
      this.scene.remove(this.cornMesh);
      this.cornMesh.dispose();
    }

    const startX = -halfWidth + spacing * 0.5;
    const startZ = -halfDepth + spacing * 0.5;
    this.cols = Math.floor((halfWidth * 2) / spacing);
    this.rows = Math.floor((halfDepth * 2) / spacing);
    const maxStalks = this.cols * this.rows;

    this.stalkX = new Float32Array(maxStalks);
    this.stalkZ = new Float32Array(maxStalks);
    this.stalkAlive = new Uint8Array(maxStalks);

    this.cornMesh = new THREE.InstancedMesh(this.stalkGeo, this.stalkMat, maxStalks);
    this.cornMesh.castShadow = !this.isSoftwareGl;
    this.cornMesh.receiveShadow = true;
    this.cornMesh.frustumCulled = false;

    let count = 0;
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const idx = r * this.cols + c;
        const jx = Math.sin(c * 12.9898 + r * 78.233) * 0.24;
        const jz = Math.cos(c * 39.346 + r * 11.135) * 0.24;
        const sx = startX + c * spacing + jx;
        const sz = startZ + r * spacing + jz;

        this.stalkX[idx] = sx;
        this.stalkZ[idx] = sz;
        this.stalkAlive[idx] = 1;

        const sc = 0.88 + ((c * 17 + r * 31) % 100) / 360;
        const rotY = ((c * 73 + r * 19) % 628) / 100;

        _vec3A.set(sx, 0, sz);
        _euler.set(0, rotY, 0);
        _quat.setFromEuler(_euler);
        _scale.set(sc, sc * (0.94 + ((idx % 7) * 0.025)), sc);
        _mat4.compose(_vec3A, _quat, _scale);
        this.cornMesh.setMatrixAt(idx, _mat4);

        const warmShift = 0.92 + ((idx * 13) % 17) * 0.01;
        _color.setRGB(warmShift, warmShift * 0.98, warmShift * 0.94);
        this.cornMesh.setColorAt(idx, _color);
        count++;
      }
    }

    this.cornMesh.instanceMatrix.needsUpdate = true;
    if (this.cornMesh.instanceColor) this.cornMesh.instanceColor.needsUpdate = true;
    this.cornMesh.computeBoundingSphere();
    this.scene.add(this.cornMesh);

    this.totalStalks = count;
    this.harvestedCount = 0;
    this.beaconMesh.visible = false;

    // Reset particles
    for (let i = 0; i < this.particleCount; i++) {
      this.particles[i].active = false;
      _mat4.makeScale(0, 0, 0);
      this.particleMesh.setMatrixAt(i, _mat4);
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
  }

  private paintFreshFieldSoil(): void {
    const ctx = this.fieldCtx;
    const size = 1024;

    // Outer grass frame blending seamlessly into meadow
    ctx.fillStyle = '#6BA83E';
    ctx.fillRect(0, 0, size, size);

    // Plowed soil rectangle inside
    const pad = 42;
    ctx.fillStyle = '#8C5E34';
    ctx.beginPath();
    ctx.roundRect(pad, pad, size - pad * 2, size - pad * 2, 26);
    ctx.fill();

    // Alternating mowed/plowed soil stripes
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(pad, pad, size - pad * 2, size - pad * 2, 26);
    ctx.clip();

    const stripeW = 24;
    for (let x = pad; x < size - pad; x += stripeW * 2) {
      ctx.fillStyle = '#7E522B';
      ctx.fillRect(x, pad, stripeW, size - pad * 2);
      ctx.fillStyle = 'rgba(54, 34, 16, 0.16)';
      ctx.fillRect(x + 4, pad, 2, size - pad * 2);
      ctx.fillRect(x + stripeW + 4, pad, 2, size - pad * 2);
    }
    ctx.restore();

    this.fieldTexture.needsUpdate = true;
    this.fieldTexDirty = false;
  }

  private worldToFieldCanvas(wx: number, wz: number): { cx: number; cy: number } {
    const totalW = this.fieldSpec.halfWidth * 2 + 12;
    const totalD = this.fieldSpec.halfDepth * 2 + 16;
    const u = (wx + totalW * 0.5) / totalW;
    const v = (wz - 2 + totalD * 0.5) / totalD;
    return { cx: u * 1024, cy: v * 1024 };
  }

  private stampStubble(wx: number, wz: number): void {
    const { cx, cy } = this.worldToFieldCanvas(wx, wz);
    if (cx < 0 || cx > 1024 || cy < 0 || cy > 1024) return;
    const ctx = this.fieldCtx;
    ctx.fillStyle = '#D9A84E';
    ctx.beginPath();
    ctx.arc(cx, cy, 3.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#9C6A2D';
    ctx.beginPath();
    ctx.arc(cx, cy, 1.3, 0, Math.PI * 2);
    ctx.fill();
    this.fieldTexDirty = true;
  }

  private stampTyreTracks(): void {
    const cos = Math.cos(this.truck.yaw);
    const sin = Math.sin(this.truck.yaw);
    const rearLocalZ = 1.18;
    const trackHalfW = 1.18;

    const ctx = this.fieldCtx;
    ctx.fillStyle = 'rgba(52, 34, 16, 0.22)';

    for (const side of [-1, 1]) {
      const localX = side * trackHalfW;
      const wx = this.truck.x + localX * cos + rearLocalZ * sin;
      const wz = this.truck.z - localX * sin + rearLocalZ * cos;
      const { cx, cy } = this.worldToFieldCanvas(wx, wz);
      if (cx < 0 || cx > 1024 || cy < 0 || cy > 1024) continue;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-this.truck.yaw);
      ctx.fillRect(-3.2, -4.5, 6.4, 9);
      ctx.restore();
    }
    this.fieldTexDirty = true;
  }

  public start(): void {
    this.lastTimeMs = performance.now();
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const rawDt = (now - this.lastTimeMs) / 1000;
      this.lastTimeMs = now;
      const dt = Math.min(rawDt, 0.05);

      this.update(dt);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private update(dt: number): void {
    this.elapsed += dt;
    if (!this.reducedMotion) {
      this.windTimeUniform.value = this.elapsed;
    }

    // Drift sky clouds lazily
    for (let i = 0; i < this.meadowBackdrop.clouds.length; i++) {
      const c = this.meadowBackdrop.clouds[i];
      c.position.x += dt * (0.8 + (i % 3) * 0.35);
      if (c.position.x > 190) c.position.x = -190;
    }

    if (this.phase === 'TITLE') {
      // Gentle scenic orbit around the parked truck & golden cornfield
      const orbitAng = this.elapsed * 0.16;
      const targetX = this.truck.x + Math.sin(orbitAng) * 15;
      const targetZ = this.truck.z - 6 + Math.cos(orbitAng) * 15;
      this.camPos.set(targetX, 7.2, targetZ);
      this.camLook.set(this.truck.x, 1.8, this.truck.z - 10);
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
      this.truckRig.cutterReel.rotation.x -= dt * 2.5;
      this.updateParticles(dt);
      return;
    }

    if (this.phase === 'PLAYING') {
      this.updateTruck(dt);
      this.harvestStalksUnderCutter();
      this.updateBeacon();
      this.emitHud(false);
    }

    this.updateParticles(dt);

    if (this.fieldTexDirty) {
      this.fieldTexture.needsUpdate = true;
      this.fieldTexDirty = false;
    }

    // Smooth third-person chase camera turning with the truck
    const fwdX = -Math.sin(this.truck.yaw);
    const fwdZ = -Math.cos(this.truck.yaw);
    const speedRatio = Math.min(1, Math.abs(this.truck.speed) / 21);

    const distBehind = 12.6 + speedRatio * 1.4;
    const heightUp = 7.4 + speedRatio * 0.6;
    const desiredCamX = this.truck.x - fwdX * distBehind;
    const desiredCamZ = this.truck.z - fwdZ * distBehind;

    const camAlpha = 1 - Math.exp(-6.8 * dt);
    this.camPos.x += (desiredCamX - this.camPos.x) * camAlpha;
    this.camPos.y += (heightUp - this.camPos.y) * camAlpha;
    this.camPos.z += (desiredCamZ - this.camPos.z) * camAlpha;

    const lookAheadDist = 7.5;
    const desiredLookX = this.truck.x + fwdX * lookAheadDist;
    const desiredLookZ = this.truck.z + fwdZ * lookAheadDist;
    const lookAlpha = 1 - Math.exp(-9.2 * dt);
    this.camLook.x += (desiredLookX - this.camLook.x) * lookAlpha;
    this.camLook.y += (1.7 - this.camLook.y) * lookAlpha;
    this.camLook.z += (desiredLookZ - this.camLook.z) * lookAlpha;

    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);

    // Subtle dynamic FOV cue when accelerating
    const targetFov = 54 + speedRatio * 3.8;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 6);
      this.camera.updateProjectionMatrix();
    }

    // Keep shadow frustum centered near truck so shadows stay sharp on large fields
    this.sunLight.position.set(this.truck.x + 28, 44, this.truck.z + 22);
    this.sunLight.target.position.set(this.truck.x, 0, this.truck.z);
    this.sunLight.target.updateMatrixWorld();
  }

  private updateTruck(dt: number): void {
    const maxForward = 21.5;
    const maxReverse = 10.5;
    const accelRate = 24;

    let throttle = 0;
    let steer = 0;

    if (this.joystick.active) {
      const mag = Math.hypot(this.joystick.dx, this.joystick.dy);
      if (mag > 0.08) {
        // Intuitive mobile chase-cam steering: dy < 0 drives forward, dy > 0.25 reverses, dx steers left/right
        if (this.joystick.dy <= 0.25) {
          throttle = Math.min(1, mag);
        } else {
          throttle = -Math.min(0.85, (this.joystick.dy - 0.2) * 1.15);
        }
        steer = Math.max(-1, Math.min(1, -this.joystick.dx * 1.2));
      }
    } else {
      const up = this.keys.has('KeyW') || this.keys.has('ArrowUp');
      const down = this.keys.has('KeyS') || this.keys.has('ArrowDown');
      const left = this.keys.has('KeyA') || this.keys.has('ArrowLeft');
      const right = this.keys.has('KeyD') || this.keys.has('ArrowRight');

      if (up) throttle += 1;
      if (down) throttle -= 0.75;
      if (left) steer += 1;
      if (right) steer -= 1;
    }

    // Gentle acceleration & coasting drag
    if (throttle !== 0) {
      this.truck.speed += throttle * accelRate * dt;
    } else {
      this.truck.speed *= Math.exp(-3.1 * dt);
      if (Math.abs(this.truck.speed) < 0.15) this.truck.speed = 0;
    }
    this.truck.speed = Math.max(-maxReverse, Math.min(maxForward, this.truck.speed));

    // Smooth, forgiving steering (still allows gentle pivot at very low speeds)
    const speedMag = Math.abs(this.truck.speed);
    const speedFactor = Math.min(1, speedMag / 7.5);
    const reverseSign = this.truck.speed < -0.5 ? -1 : 1;
    const turnSpeed = 2.05 * (0.38 + 0.62 * speedFactor);
    this.truck.yaw += steer * turnSpeed * reverseSign * dt;

    // Move along truck forward (-Z local)
    const fwdX = -Math.sin(this.truck.yaw);
    const fwdZ = -Math.cos(this.truck.yaw);
    this.truck.x += fwdX * this.truck.speed * dt;
    this.truck.z += fwdZ * this.truck.speed * dt;

    // Gentle meadow perimeter clamp so truck stays near the farm
    const boundX = this.fieldSpec.halfWidth + 24;
    const boundZ = this.fieldSpec.halfDepth + 24;
    this.truck.x = Math.max(-boundX, Math.min(boundX, this.truck.x));
    this.truck.z = Math.max(-boundZ, Math.min(boundZ, this.truck.z));

    // Visual animations: front wheel steering, wheel spin, reel spin & truck bounce
    this.truck.steerVisual += (steer - this.truck.steerVisual) * Math.min(1, dt * 11);
    this.truckRig.frontLeftPivot.rotation.y = this.truck.steerVisual * 0.42;
    this.truckRig.frontRightPivot.rotation.y = this.truck.steerVisual * 0.42;

    this.truck.wheelSpin -= this.truck.speed * dt * 1.7;
    for (const w of this.truckRig.wheelMeshes) {
      w.rotation.x = this.truck.wheelSpin;
    }

    this.truck.reelSpin -= (4.8 + speedMag * 0.45) * dt;
    this.truckRig.cutterReel.rotation.x = this.truck.reelSpin;

    // Slight truck suspension bounce, pitch & turn roll
    const speedRatio = Math.min(1, speedMag / maxForward);
    const bounce = this.reducedMotion ? 0 : Math.sin(this.elapsed * 16) * 0.032 * speedRatio;
    const targetPitch = -throttle * 0.028;
    const targetRoll = -steer * 0.045 * speedRatio;
    this.truck.pitchVisual += (targetPitch - this.truck.pitchVisual) * Math.min(1, dt * 9);
    this.truck.rollVisual += (targetRoll - this.truck.rollVisual) * Math.min(1, dt * 9);

    this.truckRig.root.position.set(this.truck.x, 0, this.truck.z);
    this.truckRig.root.rotation.y = this.truck.yaw;
    this.truckRig.bodyGroup.position.y = bounce;
    this.truckRig.bodyGroup.rotation.x = this.truck.pitchVisual;
    this.truckRig.bodyGroup.rotation.z = this.truck.rollVisual;

    // Engine hum Web Audio modulation
    soundEngine.updateEngine(true, speedRatio, throttle);

    // Stamp tyre tracks & spawn subtle dust behind rear tyres
    const distSinceTrack = Math.hypot(this.truck.x - this.truck.lastTrackX, this.truck.z - this.truck.lastTrackZ);
    if (distSinceTrack >= 0.75) {
      this.stampTyreTracks();
      this.truck.lastTrackX = this.truck.x;
      this.truck.lastTrackZ = this.truck.z;

      if (speedMag > 4.5 && Math.random() < 0.7) {
        const rearX = this.truck.x - fwdX * 1.4 + (Math.random() - 0.5) * 2.1;
        const rearZ = this.truck.z - fwdZ * 1.4 + (Math.random() - 0.5) * 2.1;
        this.spawnParticle('dust', rearX, 0.25, rearZ, (Math.random() - 0.5) * 1.5, 1.4 + Math.random(), (Math.random() - 0.5) * 1.5);
      }
    }
  }

  private harvestStalksUnderCutter(): void {
    if (!this.cornMesh || this.harvestedCount >= this.totalStalks) return;

    const { halfWidth, halfDepth, spacing } = this.fieldSpec;
    const fwdX = -Math.sin(this.truck.yaw);
    const fwdZ = -Math.cos(this.truck.yaw);
    const rightX = Math.cos(this.truck.yaw);
    const rightZ = -Math.sin(this.truck.yaw);

    const cutterX = this.truck.x + fwdX * this.truckRig.cutterForwardOffset;
    const cutterZ = this.truck.z + fwdZ * this.truckRig.cutterForwardOffset;
    const halfW = this.truckRig.cutterHalfWidth + 0.35;

    const startX = -halfWidth + spacing * 0.5;
    const startZ = -halfDepth + spacing * 0.5;

    const searchR = halfW + 1.6;
    const cMin = Math.max(0, Math.floor((cutterX - searchR - startX) / spacing));
    const cMax = Math.min(this.cols - 1, Math.ceil((cutterX + searchR - startX) / spacing));
    const rMin = Math.max(0, Math.floor((cutterZ - searchR - startZ) / spacing));
    const rMax = Math.min(this.rows - 1, Math.ceil((cutterZ + searchR - startZ) / spacing));

    let cutNow = 0;

    for (let r = rMin; r <= rMax; r++) {
      for (let c = cMin; c <= cMax; c++) {
        const idx = r * this.cols + c;
        if (this.stalkAlive[idx] === 0) continue;

        const sx = this.stalkX[idx];
        const sz = this.stalkZ[idx];
        const dx = sx - cutterX;
        const dz = sz - cutterZ;

        const fwdDist = dx * fwdX + dz * fwdZ;
        const latDist = dx * rightX + dz * rightZ;

        if (Math.abs(fwdDist) <= 1.25 && Math.abs(latDist) <= halfW) {
          this.stalkAlive[idx] = 0;
          this.harvestedCount++;
          cutNow++;

          _mat4.makeScale(0, 0, 0);
          this.cornMesh.setMatrixAt(idx, _mat4);
          this.stampStubble(sx, sz);

          // Spawn pieces flying UP and back/past the camera!
          if (cutNow <= 5) {
            const side = latDist >= 0 ? 1 : -1;
            const outVx = rightX * side * (3 + Math.random() * 5) - fwdX * (4 + Math.random() * 5);
            const outVz = rightZ * side * (3 + Math.random() * 5) - fwdZ * (4 + Math.random() * 5);
            this.spawnParticle('leaf', sx, 1.4, sz, outVx, 6.5 + Math.random() * 5.5, outVz);
            this.spawnParticle(
              'kernel',
              sx,
              1.9,
              sz,
              outVx * 0.75 + (Math.random() - 0.5) * 3,
              7.5 + Math.random() * 5.5,
              outVz * 0.75 + (Math.random() - 0.5) * 3
            );
          }
        }
      }
    }

    if (cutNow > 0) {
      this.cornMesh.instanceMatrix.needsUpdate = true;
      soundEngine.playCrunch(Math.min(1.5, cutNow * 0.25));

      if (this.harvestedCount >= this.totalStalks) {
        this.phase = 'VICTORY';
        this.beaconMesh.visible = false;
        soundEngine.updateEngine(false, 0, 0);
        soundEngine.playVictory();
        this.emitHud(true);
      }
    }
  }

  private updateBeacon(): void {
    const remaining = this.totalStalks - this.harvestedCount;
    if (remaining <= 0 || remaining > 18) {
      this.beaconMesh.visible = false;
      return;
    }

    // Highlight nearest remaining stalk gently so 100% is never frustrating
    let bestD2 = Infinity;
    let bx = 0;
    let bz = 0;
    const total = this.cols * this.rows;
    for (let i = 0; i < total; i++) {
      if (this.stalkAlive[i] === 0) continue;
      const dx = this.stalkX[i] - this.truck.x;
      const dz = this.stalkZ[i] - this.truck.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        bx = this.stalkX[i];
        bz = this.stalkZ[i];
      }
    }

    this.beaconMesh.visible = true;
    this.beaconMesh.position.set(bx, Math.sin(this.elapsed * 4) * 0.25, bz);
    this.beaconMesh.rotation.y += 0.03;
  }

  private spawnParticle(
    kind: Particle3D['kind'],
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number
  ): void {
    for (let i = 0; i < this.particleCount; i++) {
      const p = this.particles[i];
      if (!p.active) {
        p.active = true;
        p.kind = kind;
        p.x = x;
        p.y = y;
        p.z = z;
        p.vx = vx;
        p.vy = vy;
        p.vz = vz;
        p.rx = Math.random() * Math.PI * 2;
        p.ry = Math.random() * Math.PI * 2;
        p.rz = Math.random() * Math.PI * 2;
        p.vrx = (Math.random() - 0.5) * 14;
        p.vry = (Math.random() - 0.5) * 14;
        p.scale = kind === 'dust' ? 1.5 : kind === 'leaf' ? 1.15 : 0.72;
        p.life = kind === 'dust' ? 0.55 : 0.95;
        p.maxLife = p.life;

        if (kind === 'leaf') {
          _color.setHex(Math.random() < 0.5 ? 0x5ab836 : 0x459424);
        } else if (kind === 'kernel') {
          _color.setHex(Math.random() < 0.5 ? 0xfacc15 : 0xfef08a);
        } else {
          _color.setHex(0xdfd0b2);
        }
        this.particleMesh.setColorAt(i, _color);
        if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
        return;
      }
    }
  }

  private updateParticles(dt: number): void {
    let anyChanged = false;
    for (let i = 0; i < this.particleCount; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyChanged = true;

      p.life -= dt;
      if (p.life <= 0 || p.y < -0.2) {
        p.active = false;
        _mat4.makeScale(0, 0, 0);
        this.particleMesh.setMatrixAt(i, _mat4);
        continue;
      }

      if (p.kind !== 'dust') {
        p.vy -= 18 * dt;
      } else {
        p.vy *= Math.exp(-2 * dt);
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.rx += p.vrx * dt;
      p.ry += p.vry * dt;

      const fade = Math.max(0, p.life / p.maxLife);
      const sx = p.kind === 'leaf' ? p.scale * 1.45 * fade : p.scale * fade;
      const sy = p.kind === 'leaf' ? p.scale * 0.35 * fade : p.scale * fade;
      const sz = p.kind === 'leaf' ? p.scale * 0.9 * fade : p.scale * fade;

      _vec3A.set(p.x, p.y, p.z);
      _euler.set(p.rx, p.ry, p.rz);
      _quat.setFromEuler(_euler);
      _scale.set(sx, sy, sz);
      _mat4.compose(_vec3A, _quat, _scale);
      this.particleMesh.setMatrixAt(i, _mat4);
    }

    if (anyChanged) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
    }
  }
}
