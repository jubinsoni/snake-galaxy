import * as THREE from 'three';
import { HEX_RADIUS, hexKey, hexToWorld, lerpAngle } from '../game/hexMath';
import type { ShatterEvent, ShockwaveColor, SnakeEngine } from '../game/engine';
import type { PowerUpKind, RoomTheme, RoomTile, TrailSample } from '../types';

interface ShatterParticle {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  life: number;
  maxLife: number;
}

interface ShockwaveRing {
  line: THREE.LineLoop;
  mat: THREE.LineBasicMaterial;
  age: number;
  duration: number;
  active: boolean;
}

interface TileVisual {
  mesh: THREE.Mesh;
  mat: THREE.MeshLambertMaterial;
  obstacleMesh?: THREE.Mesh;
  breakableMesh?: THREE.Mesh;
  crystalMesh?: THREE.Mesh;
  bottomObstacleMesh?: THREE.Mesh;
  bottomBreakableMesh?: THREE.Mesh;
  bottomCrystalMesh?: THREE.Mesh;
  bridgeLine?: THREE.LineLoop;
  wireframeLine: THREE.LineLoop;
  baseColor: number;
  bottomBaseColor: number;
  roomIndex: number;
  kind: RoomTile['kind'];
}

interface SnakeSegmentVisual {
  group: THREE.Group;
  meshGeo: THREE.BufferGeometry;
  meshPos: Float32Array;
  lineGeo: THREE.BufferGeometry;
  linePos: Float32Array;
}

const MAX_SNAKE_SEGMENTS = 48;
const MAX_PARTICLES = 72;
const MAX_SHOCKWAVES = 8;
const ACTIVE_OUTLINE_COUNT = 6;

const THEME_PALETTES: Record<RoomTheme, { light: number; dark: number }> = {
  inferno: { light: 0xe05808, dark: 0x621800 },
  crimson: { light: 0xc8141c, dark: 0x480208 },
  cyber_teal: { light: 0x20a8bc, dark: 0x073440 },
  violet_void: { light: 0x6830ae, dark: 0x1e0840 },
  dome_dusk: { light: 0x7454a0, dark: 0x26183a }
};

export class SceneRenderer {
  public readonly renderer: THREE.WebGLRenderer | null = null;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public contextLost = false;

  private tileVisuals = new Map<string, TileVisual>();
  private letterMeshes = new Map<number, THREE.Group>();
  private powerUpMeshes = new Map<string, THREE.Group>();
  private seekerMeshes = new Map<string, THREE.Group>();
  private tileGroup = new THREE.Group();
  private snakeGroup = new THREE.Group();
  private effectsGroup = new THREE.Group();

  private headMesh!: THREE.Mesh;
  private shieldAuraMesh!: THREE.LineLoop;
  private segmentPool: SnakeSegmentVisual[] = [];
  private activeOutlinePool: THREE.LineLoop[] = [];
  private voidRingPool: THREE.LineLoop[] = [];
  private shockwavePool: ShockwaveRing[] = [];
  private transitionLinesGroup = new THREE.Group();
  private particles: ShatterParticle[] = [];

  private hexTileGeo: THREE.BufferGeometry;
  private squareTileGeo: THREE.BufferGeometry;
  private obstacleGeo: THREE.BufferGeometry;
  private breakableGeo: THREE.BufferGeometry;
  private crystalGeo: THREE.BufferGeometry;
  private hexOutlineGeo: THREE.BufferGeometry;
  private squareOutlineGeo: THREE.BufferGeometry;
  private diamondWaveGeo: THREE.BufferGeometry;
  private starfield!: THREE.Points;
  private ambientLight!: THREE.AmbientLight;
  private dirLight!: THREE.DirectionalLight;

  // Hoisted shared geometries & materials (zero leaks, zero per-tile allocations)
  private letterBoxGeo: THREE.BufferGeometry;
  private letterMat: THREE.MeshLambertMaterial;
  private bridgeLineMat: THREE.LineBasicMaterial;
  private obstacleMat: THREE.MeshLambertMaterial;
  private breakableMat: THREE.MeshLambertMaterial;
  private seekerMatRed: THREE.MeshLambertMaterial;
  private seekerMatGreen: THREE.MeshLambertMaterial;
  private crystalMatBlue: THREE.MeshLambertMaterial;
  private crystalMatGreen: THREE.MeshLambertMaterial;
  private crystalMatYellow: THREE.MeshLambertMaterial;
  private crystalMatSilver: THREE.MeshLambertMaterial;
  private whiteLineMat: THREE.LineBasicMaterial;

  private wireMatWhite: THREE.LineBasicMaterial;
  private wireMatBlue: THREE.LineBasicMaterial;
  private wireMatGreen: THREE.LineBasicMaterial;
  private wireMatYellow: THREE.LineBasicMaterial;
  private wireMatPurple: THREE.LineBasicMaterial;

  private powerUpCoreGeo: THREE.BufferGeometry;
  private powerUpRingGeo: THREE.BufferGeometry;
  private powerUpMatMagnet: THREE.MeshLambertMaterial;
  private powerUpMatShield: THREE.MeshLambertMaterial;
  private powerUpMatOverdrive: THREE.MeshLambertMaterial;
  private powerUpWireMat: THREE.LineBasicMaterial;

  private scratchColor = new THREE.Color();
  private scratchLavender = new THREE.Color(0x9aa8ff);
  private scratchRoyalBlue = new THREE.Color(0x2048ff);
  private scratchMint = new THREE.Color(0x66ff99);
  private scratchEmerald = new THREE.Color(0x18c840);
  private scratchPaleGold = new THREE.Color(0xffee66);
  private scratchAmber = new THREE.Color(0xffaa00);
  private scratchWhite = new THREE.Color(0xffffff);

  private cameraYaw = 0;
  private flipAngle = 0;
  private animTime = 0;
  private clearedRoomWireframeIndex = -1;
  private onContextLostCb?: () => void;
  private onContextRestoredCb?: () => void;

  constructor(
    container: HTMLElement,
    onContextLost?: () => void,
    onContextRestored?: () => void
  ) {
    this.onContextLostCb = onContextLost;
    this.onContextRestoredCb = onContextRestored;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x000000);
    this.scene.fog = new THREE.FogExp2(0x000000, 0.068);

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    const aspect = width / height;
    this.camera = new THREE.PerspectiveCamera(aspect < 0.8 ? 57 : 52, aspect, 0.1, 65);

    try {
      const renderer = new THREE.WebGLRenderer({
        antialias: false,
        powerPreference: 'high-performance',
        alpha: false
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height);
      renderer.setClearColor(0x000000, 1);
      container.appendChild(renderer.domElement);

      renderer.domElement.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
        this.contextLost = true;
        this.onContextLostCb?.();
      });
      renderer.domElement.addEventListener('webglcontextrestored', () => {
        this.contextLost = false;
        this.onContextRestoredCb?.();
      });

      this.renderer = renderer;
    } catch {
      this.renderer = null;
    }

    // Calibrated Three.js r174 lighting for crisp retro flat-shaded palette + Top/Underside mood shift
    this.ambientLight = new THREE.AmbientLight(0xffffff, 0.92);
    this.scene.add(this.ambientLight);

    this.dirLight = new THREE.DirectionalLight(0xffffff, 2.65);
    this.dirLight.position.set(-5, 16, 7);
    this.scene.add(this.dirLight);

    // Subtle parallax starfield dome for depth & spatial orientation during edge flips
    const starCount = 260;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const r = 24 + Math.random() * 28;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.cos(phi);
      starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xb8d0ff,
      size: 0.22,
      transparent: true,
      opacity: 0.65,
      fog: false
    });
    this.starfield = new THREE.Points(starGeo, starMat);
    this.scene.add(this.starfield);

    this.scene.add(this.tileGroup);
    this.scene.add(this.snakeGroup);
    this.scene.add(this.effectsGroup);

    this.obstacleMat = new THREE.MeshLambertMaterial({
      color: 0x8c009e,
      emissive: 0x18001c,
      flatShading: true
    });
    this.breakableMat = new THREE.MeshLambertMaterial({
      color: 0xff5a18,
      emissive: 0x581400,
      flatShading: true
    });
    this.seekerMatRed = new THREE.MeshLambertMaterial({
      color: 0xff2030,
      emissive: 0x700008,
      flatShading: true
    });
    this.seekerMatGreen = new THREE.MeshLambertMaterial({
      color: 0x20ff60,
      emissive: 0x006020,
      flatShading: true
    });
    this.crystalMatBlue = new THREE.MeshLambertMaterial({
      color: 0x4878ff,
      emissive: 0x2040c8,
      flatShading: true
    });
    this.crystalMatGreen = new THREE.MeshLambertMaterial({
      color: 0x44ff78,
      emissive: 0x108830,
      flatShading: true
    });
    this.crystalMatYellow = new THREE.MeshLambertMaterial({
      color: 0xffe838,
      emissive: 0x986800,
      flatShading: true
    });
    this.crystalMatSilver = new THREE.MeshLambertMaterial({
      color: 0xf0f4ff,
      emissive: 0x8090c0,
      flatShading: true
    });
    this.whiteLineMat = new THREE.LineBasicMaterial({ color: 0xffffff });
    this.bridgeLineMat = new THREE.LineBasicMaterial({ color: 0x6088ff });

    this.wireMatWhite = new THREE.LineBasicMaterial({ color: 0xd8e0ff });
    this.wireMatBlue = new THREE.LineBasicMaterial({ color: 0x4878ff });
    this.wireMatGreen = new THREE.LineBasicMaterial({ color: 0x40e848 });
    this.wireMatYellow = new THREE.LineBasicMaterial({ color: 0xffe430 });
    this.wireMatPurple = new THREE.LineBasicMaterial({ color: 0xd040e8 });

    this.letterBoxGeo = new THREE.BoxGeometry(0.12, 0.12, 0.12 * 1.4);
    this.letterMat = new THREE.MeshLambertMaterial({
      color: 0x48d848,
      emissive: 0x145014,
      flatShading: true
    });

    this.powerUpCoreGeo = new THREE.OctahedronGeometry(0.28, 0);
    this.powerUpRingGeo = new THREE.TorusGeometry(0.36, 0.045, 6, 12);
    this.powerUpMatMagnet = new THREE.MeshLambertMaterial({
      color: 0x40e8ff,
      emissive: 0x0c4058,
      flatShading: true
    });
    this.powerUpMatShield = new THREE.MeshLambertMaterial({
      color: 0x48ff88,
      emissive: 0x0c4824,
      flatShading: true
    });
    this.powerUpMatOverdrive = new THREE.MeshLambertMaterial({
      color: 0xffb820,
      emissive: 0x583400,
      flatShading: true
    });
    this.powerUpWireMat = new THREE.LineBasicMaterial({ color: 0xffffff });

    this.hexTileGeo = this.createTwoRingHexTileGeometry(HEX_RADIUS * 0.94, 0.78, 0.09, -0.09);
    this.squareTileGeo = this.createTwoRingPolyTileGeometry(4, HEX_RADIUS * 0.92, 0.78, 0.09, -0.09, Math.PI / 4);
    this.obstacleGeo = this.createFlatHexPrismGeometry(HEX_RADIUS * 0.9, 1.22, -0.08);
    this.breakableGeo = new THREE.ConeGeometry(HEX_RADIUS * 0.62, 0.92, 4);
    this.breakableGeo.translate(0, 0.42, 0);
    this.crystalGeo = this.createCrystalFinGeometry();
    this.hexOutlineGeo = this.createFlatHexLoopGeometry(HEX_RADIUS * 0.95);
    this.squareOutlineGeo = this.createFlatSquareLoopGeometry(HEX_RADIUS * 0.94);
    this.diamondWaveGeo = this.createDiamondLoopGeometry(1.0);

    this.buildSnakePool();
    this.buildActiveOutlinesAndRings();
    this.buildShockwavePool();
    this.buildTransitionWireframes();
    this.buildParticlePool();
  }

  private createFlatSquareLoopGeometry(radius: number): THREE.BufferGeometry {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      pts.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
    }
    return new THREE.BufferGeometry().setFromPoints(pts);
  }

  private createTwoRingPolyTileGeometry(
    sides: number,
    outerRadius: number,
    innerRatio: number,
    height: number,
    baseY: number,
    angleOffset = 0
  ): THREE.BufferGeometry {
    const innerRadius = outerRadius * innerRatio;
    const yTop = baseY + height;
    const yBot = baseY;
    const positions: number[] = [];
    const colors: number[] = [];
    const pushTri = (
      ax: number, ay: number, az: number, crA: number, cgA: number, cbA: number,
      bx: number, by: number, bz: number, crB: number, cgB: number, cbB: number,
      cx: number, cy: number, cz: number, crC: number, cgC: number, cbC: number
    ) => {
      positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
      colors.push(crA, cgA, cbA, crB, cgB, cbB, crC, cgC, cbC);
    };
    const innerPts: Array<[number, number]> = [];
    const outerPts: Array<[number, number]> = [];
    for (let i = 0; i < sides; i++) {
      const a = angleOffset + (i * Math.PI * 2) / sides;
      innerPts.push([Math.cos(a) * innerRadius, Math.sin(a) * innerRadius]);
      outerPts.push([Math.cos(a) * outerRadius, Math.sin(a) * outerRadius]);
    }
    const rim = 0.08;
    const side = 0.05;
    for (let i = 0; i < sides; i++) {
      const next = (i + 1) % sides;
      const [ix0, iz0] = innerPts[i];
      const [ix1, iz1] = innerPts[next];
      const [ox0, oz0] = outerPts[i];
      const [ox1, oz1] = outerPts[next];
      pushTri(0, yTop, 0, 1, 1, 1, ix1, yTop, iz1, 1, 1, 1, ix0, yTop, iz0, 1, 1, 1);
      pushTri(ix0, yTop, iz0, rim, rim, rim, ix1, yTop, iz1, rim, rim, rim, ox1, yTop, oz1, rim, rim, rim);
      pushTri(ix0, yTop, iz0, rim, rim, rim, ox1, yTop, oz1, rim, rim, rim, ox0, yTop, oz0, rim, rim, rim);
      pushTri(ox0, yTop, oz0, side, side, side, ox1, yTop, oz1, side, side, side, ox1, yBot, oz1, side, side, side);
      pushTri(ox0, yTop, oz0, side, side, side, ox1, yBot, oz1, side, side, side, ox0, yBot, oz0, side, side, side);
      pushTri(0, yBot, 0, 0.94, 0.94, 0.96, ix0, yBot, iz0, 0.94, 0.94, 0.96, ix1, yBot, iz1, 0.94, 0.94, 0.96);
      pushTri(ix0, yBot, iz0, rim, rim, rim, ox1, yBot, oz1, rim, rim, rim, ix1, yBot, iz1, rim, rim, rim);
      pushTri(ix0, yBot, iz0, rim, rim, rim, ox0, yBot, oz0, rim, rim, rim, ox1, yBot, oz1, rim, rim, rim);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
  }

  private createTwoRingHexTileGeometry(
    outerRadius: number,
    innerRatio: number,
    height: number,
    baseY: number
  ): THREE.BufferGeometry {
    const innerRadius = outerRadius * innerRatio;
    const yTop = baseY + height;
    const yBot = baseY;

    const positions: number[] = [];
    const colors: number[] = [];

    const pushTri = (
      ax: number, ay: number, az: number, crA: number, cgA: number, cbA: number,
      bx: number, by: number, bz: number, crB: number, cgB: number, cbB: number,
      cx: number, cy: number, cz: number, crC: number, cgC: number, cbC: number
    ) => {
      positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
      colors.push(crA, cgA, cbA, crB, cgB, cbB, crC, cgC, cbC);
    };

    const innerPts: Array<[number, number]> = [];
    const outerPts: Array<[number, number]> = [];
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      innerPts.push([cos * innerRadius, sin * innerRadius]);
      outerPts.push([cos * outerRadius, sin * outerRadius]);
    }

    const rimR = 0.07;
    const rimG = 0.07;
    const rimB = 0.09;
    const sideR = 0.04;
    const sideG = 0.04;
    const sideB = 0.06;

    for (let i = 0; i < 6; i++) {
      const next = (i + 1) % 6;
      const [ix0, iz0] = innerPts[i];
      const [ix1, iz1] = innerPts[next];
      const [ox0, oz0] = outerPts[i];
      const [ox1, oz1] = outerPts[next];

      // 1. Crisp bright inner hex pad (vertex color = 1,1,1 so mat.color shines cleanly; CCW winding for +Y normal)
      pushTri(
        0, yTop, 0, 1, 1, 1,
        ix1, yTop, iz1, 1, 1, 1,
        ix0, yTop, iz0, 1, 1, 1
      );

      // 2. Dark outer bevel border ring (vertex color = rimR, rimG, rimB)
      pushTri(
        ix0, yTop, iz0, rimR, rimG, rimB,
        ix1, yTop, iz1, rimR, rimG, rimB,
        ox1, yTop, oz1, rimR, rimG, rimB
      );
      pushTri(
        ix0, yTop, iz0, rimR, rimG, rimB,
        ox1, yTop, oz1, rimR, rimG, rimB,
        ox0, yTop, oz0, rimR, rimG, rimB
      );

      // 3. Dark side skirts
      pushTri(
        ox0, yTop, oz0, sideR, sideG, sideB,
        ox1, yTop, oz1, sideR, sideG, sideB,
        ox1, yBot, oz1, sideR, sideG, sideB
      );
      pushTri(
        ox0, yTop, oz0, sideR, sideG, sideB,
        ox1, yBot, oz1, sideR, sideG, sideB,
        ox0, yBot, oz0, sideR, sideG, sideB
      );

      // 4. Double-sided underside inner pad & dark bevel (CW winding for -Y normal; neutral tint preserves yellow/green)
      pushTri(
        0, yBot, 0, 0.94, 0.94, 0.96,
        ix0, yBot, iz0, 0.94, 0.94, 0.96,
        ix1, yBot, iz1, 0.94, 0.94, 0.96
      );
      pushTri(
        ix0, yBot, iz0, rimR, rimG, rimB,
        ox1, yBot, oz1, rimR, rimG, rimB,
        ix1, yBot, iz1, rimR, rimG, rimB
      );
      pushTri(
        ix0, yBot, iz0, rimR, rimG, rimB,
        ox0, yBot, oz0, rimR, rimG, rimB,
        ox1, yBot, oz1, rimR, rimG, rimB
      );
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
  }

  private createFlatHexPrismGeometry(
    radius: number,
    height: number,
    baseY: number
  ): THREE.BufferGeometry {
    const shape = new THREE.Shape();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const vx = Math.cos(a) * radius;
      const vy = Math.sin(a) * radius;
      if (i === 0) shape.moveTo(vx, vy);
      else shape.lineTo(vx, vy);
    }
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: height,
      bevelEnabled: false,
      steps: 1
    });
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, baseY, 0);
    const nonIndexed = geo.toNonIndexed();
    nonIndexed.computeVertexNormals();
    geo.dispose();
    return nonIndexed;
  }

  private createFlatHexLoopGeometry(radius: number): THREE.BufferGeometry {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      pts.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
    }
    return new THREE.BufferGeometry().setFromPoints(pts);
  }

  private createDiamondLoopGeometry(radius: number): THREE.BufferGeometry {
    const pts: THREE.Vector3[] = [
      new THREE.Vector3(0, 0, -radius),
      new THREE.Vector3(radius, 0, 0),
      new THREE.Vector3(0, 0, radius),
      new THREE.Vector3(-radius, 0, 0)
    ];
    return new THREE.BufferGeometry().setFromPoints(pts);
  }

  private createCrystalFinGeometry(): THREE.BufferGeometry {
    const tip = [0, 0.62, 0.1];
    const fL = [-0.04, 0.02, -0.17];
    const fR = [0.04, 0.02, -0.17];
    const bL = [-0.04, 0.02, 0.17];
    const bR = [0.04, 0.02, 0.17];

    const tris: number[] = [];
    const pushTri = (a: number[], b: number[], c: number[]) => {
      tris.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    };

    pushTri(tip, bL, fL);
    pushTri(tip, fR, bR);
    pushTri(tip, fL, fR);
    pushTri(tip, bR, bL);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(tris, 3));
    geo.computeVertexNormals();
    return geo;
  }

  private buildSnakePool(): void {
    // Diamond/arrowhead faceted snake head facing -Z
    const tip = [0, 0.14, -0.58];
    const peak = [0, 0.36, 0.04];
    const leftCheek = [-0.42, 0.1, 0.1];
    const rightCheek = [0.42, 0.1, 0.1];
    const backTop = [0, 0.3, 0.34];
    const backLeft = [-0.26, 0.04, 0.34];
    const backRight = [0.26, 0.04, 0.34];
    const bottomTip = [0, 0.04, -0.45];

    const pushTri = (arr: number[], a: number[], b: number[], c: number[]) => {
      arr.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    };

    const headTris: number[] = [];
    pushTri(headTris, tip, leftCheek, peak);
    pushTri(headTris, tip, peak, rightCheek);
    pushTri(headTris, peak, leftCheek, backLeft);
    pushTri(headTris, peak, backLeft, backTop);
    pushTri(headTris, peak, backTop, backRight);
    pushTri(headTris, peak, backRight, rightCheek);
    pushTri(headTris, tip, bottomTip, leftCheek);
    pushTri(headTris, tip, rightCheek, bottomTip);

    const headGeo = new THREE.BufferGeometry();
    headGeo.setAttribute('position', new THREE.Float32BufferAttribute(headTris, 3));
    headGeo.computeVertexNormals();

    const headMat = new THREE.MeshLambertMaterial({
      color: 0xff1010,
      emissive: 0x220000,
      flatShading: true
    });
    this.headMesh = new THREE.Mesh(headGeo, headMat);

    // White head rim + neck collar outline matching frame_03 / frame_07
    const headOutlineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0.16, -0.58),
      new THREE.Vector3(-0.42, 0.12, 0.1),
      new THREE.Vector3(-0.26, 0.06, 0.34),
      new THREE.Vector3(0, 0.31, 0.34),
      new THREE.Vector3(0.26, 0.06, 0.34),
      new THREE.Vector3(0.42, 0.12, 0.1),
      new THREE.Vector3(0, 0.16, -0.58)
    ]);
    this.headMesh.add(new THREE.Line(headOutlineGeo, this.whiteLineMat));

    const headSpineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0.16, -0.58),
      new THREE.Vector3(0, 0.37, 0.04),
      new THREE.Vector3(0, 0.31, 0.34)
    ]);
    this.headMesh.add(new THREE.Line(headSpineGeo, this.whiteLineMat));

    const shieldMat = new THREE.LineBasicMaterial({
      color: 0x55ff99,
      transparent: true,
      opacity: 0.9
    });
    this.shieldAuraMesh = new THREE.LineLoop(this.hexOutlineGeo, shieldMat);
    this.shieldAuraMesh.position.y = 0.08;
    this.shieldAuraMesh.scale.setScalar(0.68);
    this.shieldAuraMesh.visible = false;
    this.headMesh.add(this.shieldAuraMesh);

    this.snakeGroup.add(this.headMesh);

    const segMat = new THREE.MeshLambertMaterial({
      color: 0xe60808,
      emissive: 0x180000,
      flatShading: true
    });

    for (let i = 0; i < MAX_SNAKE_SEGMENTS; i++) {
      const group = new THREE.Group();
      const meshPos = new Float32Array(54);
      const meshGeo = new THREE.BufferGeometry();
      meshGeo.setAttribute('position', new THREE.BufferAttribute(meshPos, 3));
      const mesh = new THREE.Mesh(meshGeo, segMat);
      mesh.frustumCulled = false;
      group.add(mesh);

      // 6 line segments (collar + 2 base rims + top spine) * 2 vertices * 3 floats = 36 floats
      const linePos = new Float32Array(36);
      const lineGeo = new THREE.BufferGeometry();
      lineGeo.setAttribute('position', new THREE.BufferAttribute(linePos, 3));
      const lines = new THREE.LineSegments(lineGeo, this.whiteLineMat);
      lines.frustumCulled = false;
      group.add(lines);

      group.visible = false;
      this.segmentPool.push({ group, meshGeo, meshPos, lineGeo, linePos });
      this.snakeGroup.add(group);
    }
  }

  private computeSegmentTaper(idx: number, totalLength: number): number {
    if (idx >= totalLength) return 0;
    const tailStart = Math.max(1, totalLength - 3);
    if (idx <= tailStart) {
      return 1.0 - (idx / Math.max(1, tailStart)) * 0.18;
    }
    const tailFrac = (idx - tailStart) / Math.max(1, totalLength - tailStart);
    return 0.82 * Math.max(0, 1 - tailFrac);
  }

  private updateSegmentRibbon(
    vis: SnakeSegmentVisual,
    segIdx: number,
    totalLength: number,
    front: TrailSample,
    back: TrailSample,
    side: 1 | -1 = 1
  ): void {
    const taperF = this.computeSegmentTaper(segIdx, totalLength);
    const taperB = this.computeSegmentTaper(segIdx + 1, totalLength);

    const wF = 0.3 * taperF;
    const topWF = 0.12 * taperF;
    const hF = 0.24 * taperF;

    const wB = 0.3 * taperB;
    const topWB = 0.12 * taperB;
    const hB = 0.24 * taperB;

    const cosF = Math.cos(front.yaw);
    const sinF = Math.sin(front.yaw);
    const cosB = Math.cos(back.yaw);
    const sinB = Math.sin(back.yaw);

    const fBLx = front.x - wF * cosF;
    const fBLz = front.z - wF * sinF;
    const fBRx = front.x + wF * cosF;
    const fBRz = front.z + wF * sinF;
    const fTLx = front.x - topWF * cosF;
    const fTLz = front.z - topWF * sinF;
    const fTRx = front.x + topWF * cosF;
    const fTRz = front.z + topWF * sinF;

    const bBLx = back.x - wB * cosB;
    const bBLz = back.z - wB * sinB;
    const bBRx = back.x + wB * cosB;
    const bBRz = back.z + wB * sinB;
    const bTLx = back.x - topWB * cosB;
    const bTLz = back.z - topWB * sinB;
    const bTRx = back.x + topWB * cosB;
    const bTRz = back.z + topWB * sinB;

    const yBaseF = (front.y ?? 0) + (side === 1 ? 0.04 : -0.13);
    const yBaseB = (back.y ?? front.y ?? 0) + (side === 1 ? 0.04 : -0.13);
    const yTopF = yBaseF + hF * side;
    const yTopB = yBaseB + hB * side;

    const mp = vis.meshPos;
    let o = 0;
    const setTri = (
      ax: number, ay: number, az: number,
      bx: number, by: number, bz: number,
      cx: number, cy: number, cz: number
    ) => {
      if (side === 1) {
        mp[o++] = ax; mp[o++] = ay; mp[o++] = az;
        mp[o++] = bx; mp[o++] = by; mp[o++] = bz;
        mp[o++] = cx; mp[o++] = cy; mp[o++] = cz;
      } else {
        // Flip triangle winding so outward normals face away from underside
        mp[o++] = ax; mp[o++] = ay; mp[o++] = az;
        mp[o++] = cx; mp[o++] = cy; mp[o++] = cz;
        mp[o++] = bx; mp[o++] = by; mp[o++] = bz;
      }
    };

    // Top ridge plateau
    setTri(fTLx, yTopF, fTLz, bTLx, yTopB, bTLz, bTRx, yTopB, bTRz);
    setTri(fTLx, yTopF, fTLz, bTRx, yTopB, bTRz, fTRx, yTopF, fTRz);
    // Left bevel
    setTri(fBLx, yBaseF, fBLz, bBLx, yBaseB, bBLz, bTLx, yTopB, bTLz);
    setTri(fBLx, yBaseF, fBLz, bTLx, yTopB, bTLz, fTLx, yTopF, fTLz);
    // Right bevel
    setTri(fTRx, yTopF, fTRz, bTRx, yTopB, bTRz, bBRx, yBaseB, bBRz);
    setTri(fTRx, yTopF, fTRz, bBRx, yBaseB, bBRz, fBRx, yBaseF, fBRz);

    (vis.meshGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    vis.meshGeo.computeVertexNormals();

    // Crisp white collar seam, side base rims, and top center spine
    const lp = vis.linePos;
    const lineY = 0.012 * side;
    let lo = 0;
    const setSeg = (
      ax: number, ay: number, az: number,
      bx: number, by: number, bz: number
    ) => {
      lp[lo++] = ax; lp[lo++] = ay; lp[lo++] = az;
      lp[lo++] = bx; lp[lo++] = by; lp[lo++] = bz;
    };

    setSeg(fBLx, yBaseF + lineY, fBLz, fTLx, yTopF + lineY, fTLz);
    setSeg(fTLx, yTopF + lineY, fTLz, fTRx, yTopF + lineY, fTRz);
    setSeg(fTRx, yTopF + lineY, fTRz, fBRx, yBaseF + lineY, fBRz);
    setSeg(fBLx, yBaseF + lineY, fBLz, bBLx, yBaseB + lineY, bBLz);
    setSeg(fBRx, yBaseF + lineY, fBRz, bBRx, yBaseB + lineY, bBRz);
    setSeg(front.x, yTopF + lineY, front.z, back.x, yTopB + lineY, back.z);

    (vis.lineGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  private buildActiveOutlinesAndRings(): void {
    const colors = [0xffffff, 0xe8ecff, 0xc8d4ff, 0xa8b8e0, 0x8898c0, 0x6878a0];
    for (let i = 0; i < ACTIVE_OUTLINE_COUNT; i++) {
      const mat = new THREE.LineBasicMaterial({
        color: colors[i] ?? 0x8898c0
      });
      const loop = new THREE.LineLoop(this.hexOutlineGeo, mat);
      loop.position.y = 0.03;
      loop.visible = false;
      this.activeOutlinePool.push(loop);
      this.effectsGroup.add(loop);
    }

    for (let i = 0; i < 4; i++) {
      const mat = new THREE.LineBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.85
      });
      const ring = new THREE.LineLoop(this.hexOutlineGeo, mat);
      ring.position.y = 0.02;
      ring.visible = false;
      this.voidRingPool.push(ring);
      this.effectsGroup.add(ring);
    }
  }

  private buildShockwavePool(): void {
    for (let i = 0; i < MAX_SHOCKWAVES; i++) {
      const mat = new THREE.LineBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.9
      });
      const line = new THREE.LineLoop(this.diamondWaveGeo, mat);
      line.visible = false;
      this.effectsGroup.add(line);
      this.shockwavePool.push({
        line,
        mat,
        age: 0,
        duration: 0.55,
        active: false
      });
    }
  }

  private buildTransitionWireframes(): void {
    const lineMat = new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.72
    });
    const pts: THREE.Vector3[] = [];
    for (let i = -3; i <= 3; i++) {
      pts.push(new THREE.Vector3(i * 1.4, -2, -6));
      pts.push(new THREE.Vector3(i * 2.2, 4, -14));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    this.transitionLinesGroup.add(new THREE.LineSegments(geo, lineMat));
    this.transitionLinesGroup.visible = false;
    this.effectsGroup.add(this.transitionLinesGroup);
  }

  private buildParticlePool(): void {
    const triGeo = new THREE.BufferGeometry();
    triGeo.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        [-0.14, 0, 0, 0.14, 0, 0, 0, 0.24, 0.05],
        3
      )
    );
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        side: THREE.DoubleSide
      });
      const mesh = new THREE.Mesh(triGeo, mat);
      mesh.visible = false;
      this.effectsGroup.add(mesh);
      this.particles.push({
        mesh,
        mat,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        life: 0,
        maxLife: 0.6
      });
    }
  }

  public spawnShockwave(x: number, y: number, z: number, color: ShockwaveColor = 'white'): void {
    const slot = this.shockwavePool.find((s) => !s.active) ?? this.shockwavePool[0];
    slot.active = true;
    slot.age = 0;
    slot.duration = 0.55;
    const hex =
      color === 'blue'
        ? 0x6090ff
        : color === 'yellow'
        ? 0xffe840
        : color === 'green'
        ? 0x58ff70
        : 0xffffff;
    slot.mat.color.setHex(hex);
    slot.mat.opacity = 0.95;
    slot.line.position.set(x, y + 0.04, z);
    slot.line.scale.set(0.65, 1, 0.65);
    slot.line.rotation.y = this.animTime * 0.5;
    slot.line.visible = true;
  }

  public spawnShatter(ev: ShatterEvent): void {
    const palette =
      ev.color === 'crash'
        ? [0xff2020, 0xffffff, 0xff8800]
        : ev.color === 'yellow'
        ? [0xffff66, 0xffffff, 0xd4d400]
        : ev.color === 'green'
        ? [0x66ff66, 0xffffff, 0x209620]
        : [0xffffff, 0xb8c8ff, 0x3858ff];

    let spawned = 0;
    for (const p of this.particles) {
      if (p.life > 0) continue;
      const angle = (spawned / Math.max(1, ev.count)) * Math.PI * 2 + Math.random() * 0.6;
      const speed = 2.2 + Math.random() * 4.5;
      p.mesh.position.set(ev.x, ev.y, ev.z);
      p.mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      p.mesh.scale.setScalar(0.85 + Math.random() * 0.85);
      p.mat.color.setHex(palette[spawned % palette.length]);
      p.vx = Math.cos(angle) * speed;
      p.vy = 2.5 + Math.random() * 3.8;
      p.vz = Math.sin(angle) * speed;
      p.rx = (Math.random() - 0.5) * 16;
      p.ry = (Math.random() - 0.5) * 16;
      p.maxLife = 0.45 + Math.random() * 0.38;
      p.life = p.maxLife;
      p.mesh.visible = true;
      spawned++;
      if (spawned >= ev.count) break;
    }
  }

  public resetTransientVisuals(): void {
    this.clearedRoomWireframeIndex = -1;
    this.flipAngle = 0;
    for (const p of this.particles) {
      p.life = 0;
      p.mesh.visible = false;
    }
    for (const sw of this.shockwavePool) {
      sw.active = false;
      sw.line.visible = false;
    }
    for (const vis of this.tileVisuals.values()) {
      vis.wireframeLine.visible = false;
    }
    this.transitionLinesGroup.visible = false;
  }

  private shadeHex(hex: number, factor: number): number {
    const r = Math.min(255, Math.round(((hex >> 16) & 0xff) * factor));
    const g = Math.min(255, Math.round(((hex >> 8) & 0xff) * factor));
    const b = Math.min(255, Math.round((hex & 0xff) * factor));
    return (r << 16) | (g << 8) | b;
  }

  private getTileBaseColor(tile: RoomTile, kindOverride?: RoomTile['kind']): number {
    const kind = kindOverride ?? tile.kind;
    const isLight = ((tile.q + tile.r) & 1) === 0;
    const parityFactor = isLight ? 1.0 : 0.72;

    if (kind === 'path_blue') return isLight ? 0x002ce0 : 0x001cb0;
    if (kind === 'path_green') return isLight ? 0x20a424 : 0x147818;
    if (kind === 'path_yellow') return isLight ? 0xd8cc00 : 0xa89c00;
    if (kind === 'letter_pad') return isLight ? 0x28e078 : 0x18a050;
    if (kind === 'bridge') return 0x2048e8;

    if (kindOverride === undefined && tile.speedCell === 'fast') return 0x10d858;
    if (kindOverride === undefined && tile.speedCell === 'slow') return 0xd81828;

    if (kindOverride === undefined && tile.colorOverride !== undefined) {
      return this.shadeHex(tile.colorOverride, parityFactor);
    }

    const pal = THEME_PALETTES[tile.baseTheme] ?? THEME_PALETTES.inferno;
    return isLight ? pal.light : pal.dark;
  }

  private getWireframeMaterial(tile: RoomTile): THREE.LineBasicMaterial {
    if (tile.hasObstacle) return this.wireMatPurple;
    if (tile.kind === 'path_blue' || tile.kind === 'bridge') return this.wireMatBlue;
    if (tile.kind === 'path_green' || tile.kind === 'letter_pad') return this.wireMatGreen;
    if (tile.kind === 'path_yellow') return this.wireMatYellow;
    return this.wireMatWhite;
  }

  private build3DLetterMesh(letter: string): THREE.Group {
    const group = new THREE.Group();
    const patterns: Record<string, string[]> = {
      S: ['01110', '10001', '10000', '01110', '00001', '10001', '01110'],
      N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
      A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
      K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
      E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111']
    };
    const grid = patterns[letter] ?? patterns.A;
    const cell = 0.12;

    for (let row = 0; row < grid.length; row++) {
      for (let col = 0; col < grid[row].length; col++) {
        if (grid[row][col] === '1') {
          const voxel = new THREE.Mesh(this.letterBoxGeo, this.letterMat);
          voxel.position.set((col - 2) * cell, (3.5 - row) * cell, 0);
          group.add(voxel);
        }
      }
    }
    return group;
  }

  private buildPowerUpMesh(kind: PowerUpKind): THREE.Group {
    const group = new THREE.Group();
    const coreMat =
      kind === 'magnet' || kind === 'tunnel'
        ? this.powerUpMatMagnet
        : kind === 'shield' || kind === 'extra_life'
        ? this.powerUpMatShield
        : this.powerUpMatOverdrive;

    const core = new THREE.Mesh(this.powerUpCoreGeo, coreMat);
    const ring = new THREE.Mesh(this.powerUpRingGeo, coreMat);
    ring.rotation.x = Math.PI / 3;

    const cage = new THREE.LineLoop(this.diamondWaveGeo, this.powerUpWireMat);
    cage.scale.setScalar(0.45);
    cage.rotation.x = Math.PI / 4;

    group.add(core);
    group.add(ring);
    group.add(cage);
    return group;
  }

  private getCrystalMaterial(kind: RoomTile['kind'], useSilverFallback: boolean): THREE.MeshLambertMaterial {
    if (kind === 'path_green') return this.crystalMatGreen;
    if (kind === 'path_yellow') return this.crystalMatYellow;
    if (kind === 'path_blue') return this.crystalMatBlue;
    return useSilverFallback ? this.crystalMatSilver : this.crystalMatBlue;
  }

  private applyTileFlashColor(
    vis: TileVisual,
    flashTimer: number,
    activeBaseColor: number,
    activeKind: RoomTile['kind'],
    hasActiveCrystal: boolean,
    tileR: number
  ): void {
    // Per-color flash ramp + subtle travelling emissive pulse along uncollected crystal paths
    if (flashTimer <= 0) {
      vis.mat.color.setHex(activeBaseColor);
      if (hasActiveCrystal && activeKind.startsWith('path_')) {
        const wave = 0.5 + 0.5 * Math.sin(this.animTime * 4.2 - tileR * 0.85);
        const pulse = 0.08 + wave * 0.2;
        vis.mat.emissive.setHex(activeBaseColor).multiplyScalar(pulse);
      } else if (activeKind === 'letter_pad') {
        const wave = 0.5 + 0.5 * Math.sin(this.animTime * 3.6);
        vis.mat.emissive.setHex(0x18c058).multiplyScalar(0.12 + wave * 0.16);
      } else {
        vis.mat.emissive.setHex(0x000000);
      }
      return;
    }

    const mid =
      activeKind === 'path_green'
        ? this.scratchMint
        : activeKind === 'path_yellow'
        ? this.scratchPaleGold
        : this.scratchLavender;
    const low =
      activeKind === 'path_green'
        ? this.scratchEmerald
        : activeKind === 'path_yellow'
        ? this.scratchAmber
        : this.scratchRoyalBlue;

    const f = Math.min(1, flashTimer);
    if (f >= 0.65) {
      const t = (f - 0.65) / 0.35;
      this.scratchColor.copy(mid).lerp(this.scratchWhite, t);
    } else if (f >= 0.28) {
      const t = (f - 0.28) / 0.37;
      this.scratchColor.copy(low).lerp(mid, t);
    } else {
      const t = f / 0.28;
      this.scratchColor.setHex(activeBaseColor).lerp(low, t);
    }
    vis.mat.color.copy(this.scratchColor);
    vis.mat.emissive.copy(low).multiplyScalar(f * 0.42);
  }

  private syncTilesWithEngine(engine: SnakeEngine): void {
    // Reconcile stale tiles on restart / room switch
    if (this.tileVisuals.size > engine.tiles.size) {
      for (const [k, vis] of this.tileVisuals.entries()) {
        if (!engine.tiles.has(k)) {
          this.tileGroup.remove(vis.mesh);
          vis.mat.dispose();
          if (vis.obstacleMesh) this.tileGroup.remove(vis.obstacleMesh);
          if (vis.breakableMesh) this.tileGroup.remove(vis.breakableMesh);
          if (vis.crystalMesh) this.tileGroup.remove(vis.crystalMesh);
          if (vis.bottomObstacleMesh) this.tileGroup.remove(vis.bottomObstacleMesh);
          if (vis.bottomBreakableMesh) this.tileGroup.remove(vis.bottomBreakableMesh);
          if (vis.bottomCrystalMesh) this.tileGroup.remove(vis.bottomCrystalMesh);
          if (vis.bridgeLine) this.tileGroup.remove(vis.bridgeLine);
          this.tileGroup.remove(vis.wireframeLine);
          this.tileVisuals.delete(k);
        }
      }
    }

    // Also reconcile if tile keys differ (e.g. starting from Room 2 -> restarting to Room 0)
    for (const [k, vis] of this.tileVisuals.entries()) {
      if (!engine.tiles.has(k)) {
        this.tileGroup.remove(vis.mesh);
        vis.mat.dispose();
        if (vis.obstacleMesh) this.tileGroup.remove(vis.obstacleMesh);
        if (vis.crystalMesh) this.tileGroup.remove(vis.crystalMesh);
        if (vis.bottomObstacleMesh) this.tileGroup.remove(vis.bottomObstacleMesh);
        if (vis.bottomCrystalMesh) this.tileGroup.remove(vis.bottomCrystalMesh);
        if (vis.bridgeLine) this.tileGroup.remove(vis.bridgeLine);
        this.tileGroup.remove(vis.wireframeLine);
        this.tileVisuals.delete(k);
      }
    }

    // Reconcile stale 3D letters
    for (const [idx, group] of this.letterMeshes.entries()) {
      if (!engine.letterPickups.has(idx)) {
        this.tileGroup.remove(group);
        this.letterMeshes.delete(idx);
      }
    }

    // Reconcile stale PowerUps
    for (const [id, group] of this.powerUpMeshes.entries()) {
      if (!engine.powerUps.has(id)) {
        this.tileGroup.remove(group);
        this.powerUpMeshes.delete(id);
      }
    }

    this.clearedRoomWireframeIndex =
      engine.roomTransitionTimer > 0 && engine.currentRoomIndex > 0
        ? engine.currentRoomIndex - 1
        : -1;

    for (const tile of engine.tiles.values()) {
      let vis = this.tileVisuals.get(tile.key);
      const pos = hexToWorld(tile.q, tile.r);

      if (!vis) {
        const baseColor = this.getTileBaseColor(tile);
        const bottomBaseColor = this.getTileBaseColor(tile, tile.bottomKind ?? tile.kind);
        const mat = new THREE.MeshLambertMaterial({
          color: baseColor,
          vertexColors: true,
          flatShading: true
        });
        const mesh = new THREE.Mesh(this.hexTileGeo, mat);
        mesh.position.set(pos.x, tile.elevation, pos.z);

        let bridgeLine: THREE.LineLoop | undefined;
        if (tile.kind === 'bridge') {
          mesh.visible = false;
          bridgeLine = new THREE.LineLoop(this.hexOutlineGeo, this.bridgeLineMat);
          bridgeLine.position.set(pos.x, tile.elevation + 0.01, pos.z);
          bridgeLine.visible = tile.tileUnlocked;
          this.tileGroup.add(bridgeLine);
        }
        this.tileGroup.add(mesh);

        let obstacleMesh: THREE.Mesh | undefined;
        if (tile.hasObstacle) {
          obstacleMesh = new THREE.Mesh(this.obstacleGeo, this.obstacleMat);
          obstacleMesh.position.set(pos.x, tile.elevation, pos.z);
          this.tileGroup.add(obstacleMesh);
        }

        let breakableMesh: THREE.Mesh | undefined;
        if (tile.hasBreakableWall) {
          breakableMesh = new THREE.Mesh(this.breakableGeo, this.breakableMat);
          breakableMesh.position.set(pos.x, tile.elevation, pos.z);
          this.tileGroup.add(breakableMesh);
        }

        let crystalMesh: THREE.Mesh | undefined;
        if (tile.crystalActive) {
          const useSilver = (Math.abs(tile.q + tile.r) & 1) === 1;
          crystalMesh = new THREE.Mesh(
            this.crystalGeo,
            this.getCrystalMaterial(tile.kind, useSilver)
          );
          crystalMesh.position.set(pos.x, tile.elevation + 0.04, pos.z);
          this.tileGroup.add(crystalMesh);
        }

        // Mirrored flipside obstacles & crystals hanging downward (-Y)
        let bottomObstacleMesh: THREE.Mesh | undefined;
        if (tile.bottomHasObstacle) {
          bottomObstacleMesh = new THREE.Mesh(this.obstacleGeo, this.obstacleMat);
          bottomObstacleMesh.scale.set(1, -1, 1);
          bottomObstacleMesh.position.set(pos.x, tile.elevation - 0.09, pos.z);
          this.tileGroup.add(bottomObstacleMesh);
        }

        let bottomBreakableMesh: THREE.Mesh | undefined;
        if (tile.bottomHasBreakableWall) {
          bottomBreakableMesh = new THREE.Mesh(this.breakableGeo, this.breakableMat);
          bottomBreakableMesh.scale.set(1, -1, 1);
          bottomBreakableMesh.position.set(pos.x, tile.elevation - 0.09, pos.z);
          this.tileGroup.add(bottomBreakableMesh);
        }

        let bottomCrystalMesh: THREE.Mesh | undefined;
        if (tile.bottomCrystalActive) {
          const useSilver = (Math.abs(tile.q - tile.r) & 1) === 1;
          bottomCrystalMesh = new THREE.Mesh(
            this.crystalGeo,
            this.getCrystalMaterial(tile.bottomKind ?? tile.kind, useSilver)
          );
          bottomCrystalMesh.scale.set(1, -1, 1);
          bottomCrystalMesh.position.set(pos.x, tile.elevation - 0.13, pos.z);
          this.tileGroup.add(bottomCrystalMesh);
        }

        const wireframeLine = new THREE.LineLoop(
          this.hexOutlineGeo,
          this.getWireframeMaterial(tile)
        );
        wireframeLine.position.set(pos.x, tile.elevation + 0.02, pos.z);
        wireframeLine.visible = false;
        this.tileGroup.add(wireframeLine);

        vis = {
          mesh,
          mat,
          obstacleMesh,
          breakableMesh,
          crystalMesh,
          bottomObstacleMesh,
          bottomBreakableMesh,
          bottomCrystalMesh,
          bridgeLine,
          wireframeLine,
          baseColor,
          bottomBaseColor,
          roomIndex: tile.roomIndex,
          kind: tile.kind
        };
        this.tileVisuals.set(tile.key, vis);
      }

      const inWireframeTransition = tile.roomIndex === this.clearedRoomWireframeIndex;
      const isTop = engine.surfaceSide === 1;

      const targetOutlineGeo = engine.gridMode === 'square' ? this.squareOutlineGeo : this.hexOutlineGeo;
      if (vis.wireframeLine.geometry !== targetOutlineGeo) {
        vis.wireframeLine.geometry = targetOutlineGeo;
      }

      if (inWireframeTransition) {
        vis.mesh.visible = false;
        if (vis.obstacleMesh) vis.obstacleMesh.visible = false;
        if (vis.crystalMesh) vis.crystalMesh.visible = false;
        if (vis.bottomObstacleMesh) vis.bottomObstacleMesh.visible = false;
        if (vis.bottomCrystalMesh) vis.bottomCrystalMesh.visible = false;
        if (vis.bridgeLine) vis.bridgeLine.visible = false;
        vis.wireframeLine.visible = tile.kind !== 'bridge' || tile.tileUnlocked;
        vis.wireframeLine.position.set(pos.x, tile.elevation + 0.02, pos.z);
      } else {
        const activeKind = isTop ? tile.kind : (tile.bottomKind ?? tile.kind);
        const activeCrystal = isTop ? tile.crystalActive : Boolean(tile.bottomCrystalActive);
        // Subtle persistent colored outline on active path tiles & letter_pad
        const showColoredRim =
          (activeCrystal && activeKind.startsWith('path_')) || (isTop && tile.kind === 'letter_pad');
        vis.wireframeLine.visible = showColoredRim;
        if (showColoredRim) {
          vis.wireframeLine.position.set(pos.x, tile.elevation + (isTop ? 0.015 : -0.105), pos.z);
        }
        if (tile.kind === 'bridge') {
          vis.mesh.visible = false;
          if (vis.bridgeLine) {
            vis.bridgeLine.visible = tile.tileUnlocked;
            vis.bridgeLine.position.set(pos.x, tile.elevation + (isTop ? 0.01 : -0.1), pos.z);
          }
        } else {
          const activeObs = isTop ? tile.hasObstacle : Boolean(tile.bottomHasObstacle);
          const targetGeo = engine.gridMode === 'square' ? this.squareTileGeo : this.hexTileGeo;
          if (vis.mesh.geometry !== targetGeo) {
            vis.mesh.geometry = targetGeo;
          }
          vis.mesh.visible = true;
          if (vis.obstacleMesh) {
            vis.obstacleMesh.visible = tile.hasObstacle;
            vis.obstacleMesh.position.set(pos.x, tile.elevation, pos.z);
          }
          if (vis.breakableMesh) {
            vis.breakableMesh.visible = Boolean(tile.hasBreakableWall);
            vis.breakableMesh.position.set(pos.x, tile.elevation, pos.z);
          }
          if (vis.bottomObstacleMesh) {
            vis.bottomObstacleMesh.visible = Boolean(tile.bottomHasObstacle);
            vis.bottomObstacleMesh.position.set(pos.x, tile.elevation - 0.09, pos.z);
          }
          if (vis.bottomBreakableMesh) {
            vis.bottomBreakableMesh.visible = Boolean(tile.bottomHasBreakableWall);
            vis.bottomBreakableMesh.position.set(pos.x, tile.elevation - 0.09, pos.z);
          }
          if (!activeObs) {
            this.applyTileFlashColor(
              vis,
              isTop ? tile.flashTimer : (tile.bottomFlashTimer ?? 0),
              isTop ? vis.baseColor : vis.bottomBaseColor,
              activeKind,
              activeCrystal,
              tile.r
            );
          }
        }

        if (vis.crystalMesh) {
          vis.crystalMesh.visible = tile.crystalActive;
          if (tile.crystalActive) {
            vis.crystalMesh.rotation.y = this.animTime * 2.2 + tile.r * 0.4;
            vis.crystalMesh.position.y =
              tile.elevation + 0.05 + Math.sin(this.animTime * 4 + tile.q) * 0.03;
          }
        }

        if (vis.bottomCrystalMesh) {
          vis.bottomCrystalMesh.visible = Boolean(tile.bottomCrystalActive);
          if (tile.bottomCrystalActive) {
            vis.bottomCrystalMesh.rotation.y = -(this.animTime * 2.2 + tile.r * 0.4);
            vis.bottomCrystalMesh.position.y =
              tile.elevation - 0.14 - Math.sin(this.animTime * 4 + tile.q) * 0.03;
          }
        }
      }
    }

    // Sync rotating 3D Letter Pickups with elevation
    for (const [roomIdx, pickup] of engine.letterPickups.entries()) {
      let group = this.letterMeshes.get(roomIdx);
      const tile = engine.tiles.get(hexKey(pickup.q, pickup.r));
      const elev = tile?.elevation ?? 0;
      if (!group) {
        group = this.build3DLetterMesh(pickup.letter);
        const pos = hexToWorld(pickup.q, pickup.r);
        group.position.set(pos.x, elev + 0.56, pos.z);
        this.tileGroup.add(group);
        this.letterMeshes.set(roomIdx, group);
      }
      const inWire = pickup.roomIndex === this.clearedRoomWireframeIndex;
      group.visible = !pickup.collected && !inWire;
      if (group.visible) {
        group.rotation.y = this.animTime * 2.4;
        group.position.y = elev + 0.58 + Math.sin(this.animTime * 3.5) * 0.06;
      }
    }

    // Sync rotating 3D Power-Up Pickups with elevation
    for (const pu of engine.powerUps.values()) {
      let group = this.powerUpMeshes.get(pu.id);
      const tile = engine.tiles.get(hexKey(pu.q, pu.r));
      const elev = tile?.elevation ?? 0;
      if (!group) {
        group = this.buildPowerUpMesh(pu.kind);
        const pos = hexToWorld(pu.q, pu.r);
        group.position.set(pos.x, elev + 0.46, pos.z);
        this.tileGroup.add(group);
        this.powerUpMeshes.set(pu.id, group);
      }
      const inWire = pu.roomIndex === this.clearedRoomWireframeIndex;
      group.visible = !pu.collected && !inWire;
      if (group.visible) {
        group.rotation.y = this.animTime * 2.8;
        group.position.y = elev + 0.46 + Math.sin(this.animTime * 4.2 + pu.q) * 0.06;
      }
    }
  }

  public resize(width: number, height: number): void {
    if (!this.renderer) return;
    const w = Math.max(1, width);
    const h = Math.max(1, height);
    const aspect = w / h;
    this.camera.fov = aspect < 0.8 ? 57 : 52;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  public render(engine: SnakeEngine, dt: number): void {
    if (engine.phase !== 'paused') {
      this.animTime += dt;
    }

    this.syncTilesWithEngine(engine);

    // Position snake head & seamless articulated ribbon segments draped over elevation & active face
    const side = engine.surfaceSide;
    this.headMesh.position.set(
      engine.headWorld.x,
      engine.headElevation + (side === 1 ? 0.02 : -0.11),
      engine.headWorld.z
    );
    this.headMesh.rotation.y = -engine.headWorld.yaw;
    this.headMesh.scale.set(1, side, 1);
    this.shieldAuraMesh.visible = engine.shieldActive;
    if (engine.shieldActive) {
      this.shieldAuraMesh.rotation.y = this.animTime * 3.0;
    }

    const crossSections = engine.sampleRibbonCrossSections();
    for (let i = 0; i < this.segmentPool.length; i++) {
      const seg = this.segmentPool[i];
      if (i + 1 < crossSections.length) {
        seg.group.visible = true;
        this.updateSegmentRibbon(
          seg,
          i,
          engine.snakeLength,
          crossSections[i],
          crossSections[i + 1],
          side
        );
      } else {
        seg.group.visible = false;
      }
    }

    // Active tile white wireframe outlines beneath snake (6-tile pool synced with grid mode, elevation & active face)
    const activeOutlineGeo = engine.gridMode === 'square' ? this.squareOutlineGeo : this.hexOutlineGeo;
    for (let i = 0; i < this.activeOutlinePool.length; i++) {
      const loop = this.activeOutlinePool[i];
      if (loop.geometry !== activeOutlineGeo) {
        loop.geometry = activeOutlineGeo;
      }
      const key = engine.activeTileKeys[i];
      if (key) {
        const tile = engine.tiles.get(key);
        if (tile) {
          const p = hexToWorld(tile.q, tile.r);
          loop.position.set(p.x, tile.elevation + (side === 1 ? 0.03 : -0.12), p.z);
          loop.visible = true;
          continue;
        }
      }
      loop.visible = false;
    }

    // Void leap concentric pulsing white wireframe hex rings
    for (let i = 0; i < this.voidRingPool.length; i++) {
      const ring = this.voidRingPool[i];
      if (engine.voidLeaping) {
        ring.visible = true;
        const phase = (this.animTime * 1.4 + i * 0.25) % 1;
        const scale = 0.55 + phase * 1.05;
        ring.position.set(
          engine.headWorld.x,
          engine.headElevation + 0.015,
          engine.headWorld.z
        );
        ring.scale.set(scale, 1, scale);
        (ring.material as THREE.LineBasicMaterial).opacity = 1 - phase * 0.75;
      } else {
        ring.visible = false;
      }
    }

    // Pooled expanding 3D wireframe diamond shockwaves
    for (const sw of this.shockwavePool) {
      if (!sw.active) continue;
      sw.age += dt;
      if (sw.age >= sw.duration) {
        sw.active = false;
        sw.line.visible = false;
        continue;
      }
      const p = sw.age / sw.duration;
      const scale = 0.65 + p * 4.4;
      sw.line.scale.set(scale, 1, scale);
      sw.mat.opacity = Math.max(0, 1 - p);
    }

    // Room transition warp streak lines
    if (engine.roomTransitionTimer > 0) {
      this.transitionLinesGroup.visible = true;
      const t = 1 - engine.roomTransitionTimer / 1.4;
      this.transitionLinesGroup.position.set(
        engine.headWorld.x,
        engine.headElevation + 0.4,
        engine.headWorld.z - 2
      );
      this.transitionLinesGroup.rotation.y = -this.cameraYaw;
      this.transitionLinesGroup.scale.setScalar(0.6 + t * 2.2);
    } else {
      this.transitionLinesGroup.visible = false;
    }

    // Update shatter burst particles
    for (const p of this.particles) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      p.vy -= 11.5 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += p.rx * dt;
      p.mesh.rotation.y += p.ry * dt;
      p.mesh.scale.setScalar(Math.max(0.1, p.life / p.maxLife));
    }

    // Sync roaming N-Gage AI Seekers
    for (const [id, group] of this.seekerMeshes.entries()) {
      if (!engine.seekers.some((s) => s.id === id)) {
        this.effectsGroup.remove(group);
        this.seekerMeshes.delete(id);
      }
    }
    for (const sk of engine.seekers) {
      let group = this.seekerMeshes.get(sk.id);
      if (!group) {
        group = new THREE.Group();
        const core = new THREE.Mesh(
          this.powerUpCoreGeo,
          sk.kind === 'red' ? this.seekerMatRed : this.seekerMatGreen
        );
        const halo = new THREE.Mesh(
          this.powerUpRingGeo,
          sk.kind === 'red' ? this.seekerMatRed : this.seekerMatGreen
        );
        halo.scale.setScalar(1.05);
        halo.rotation.x = Math.PI / 2;
        group.add(core);
        group.add(halo);
        this.effectsGroup.add(group);
        this.seekerMeshes.set(sk.id, group);
      }
      group.visible = sk.active && sk.roomIndex === engine.currentRoomIndex;
      if (group.visible) {
        group.position.set(sk.x, sk.y + Math.sin(this.animTime * 5 + sk.x) * 0.08, sk.z);
        group.rotation.y = this.animTime * 3.8;
      }
    }

    // Trailing chase camera smoothly tracking terrain elevation, C-key camera modes, Q/R glance & 180° edge flip
    this.cameraYaw = lerpAngle(
      this.cameraYaw,
      engine.headWorld.yaw + engine.cameraGlance * 0.65,
      1 - Math.exp(-4.6 * Math.max(dt, 0.001))
    );
    const targetFlip = engine.surfaceSide === 1 ? 0 : Math.PI;
    this.flipAngle += (targetFlip - this.flipAngle) * (1 - Math.exp(-8.5 * Math.max(dt, 0.001)));

    const backDist = engine.cameraMode === 'close' ? 3.8 : engine.cameraMode === 'high' ? 6.2 : 4.8;
    const camHeightBase = engine.cameraMode === 'close' ? 2.4 : engine.cameraMode === 'high' ? 5.1 : 3.25;
    const lookAhead = engine.cameraMode === 'close' ? 2.4 : engine.cameraMode === 'high' ? 2.6 : 2.85;

    const fwdX = Math.sin(this.cameraYaw);
    const fwdZ = -Math.cos(this.cameraYaw);
    const rightX = -fwdZ;
    const rightZ = fwdX;

    // Smoothly roll camera up-vector around forward axis during edge flip
    this.camera.up.set(
      rightX * Math.sin(this.flipAngle),
      Math.cos(this.flipAngle),
      rightZ * Math.sin(this.flipAngle)
    ).normalize();

    let shakeX = 0;
    let shakeY = 0;
    if (engine.screenShake > 0) {
      shakeX = (Math.random() - 0.5) * 0.32 * engine.screenShake;
      shakeY = (Math.random() - 0.5) * 0.28 * engine.screenShake;
    }

    // Subtle parallax starfield follows camera center & distinguishes Top vs Underside lighting mood
    this.starfield.position.set(engine.headWorld.x, engine.headElevation, engine.headWorld.z);
    this.starfield.rotation.y = this.animTime * 0.015;
    if (side === 1) {
      this.ambientLight.color.setHex(0xffffff);
      this.dirLight.color.setHex(0xffffff);
    } else {
      this.ambientLight.color.setHex(0xffe0f4);
      this.dirLight.color.setHex(0xffc4ec);
    }

    const camVert = Math.cos(this.flipAngle) * camHeightBase;
    const camSideSwing = Math.sin(this.flipAngle) * 1.9;
    const camFlipPull = Math.sin(this.flipAngle) * 0.95;
    this.camera.position.set(
      engine.headWorld.x - fwdX * (backDist + camFlipPull) + rightX * camSideSwing + shakeX,
      engine.headElevation + camVert + shakeY,
      engine.headWorld.z - fwdZ * (backDist + camFlipPull) + rightZ * camSideSwing
    );
    this.camera.lookAt(
      engine.headWorld.x + fwdX * lookAhead,
      engine.headElevation + Math.cos(this.flipAngle) * 0.16,
      engine.headWorld.z + fwdZ * lookAhead
    );

    if (this.renderer && !this.contextLost) {
      this.renderer.render(this.scene, this.camera);
    }
  }
}
