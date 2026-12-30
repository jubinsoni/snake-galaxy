import * as THREE from 'three';
import { HEX_RADIUS, lerpAngle, hexToWorld } from '../game/hexMath';
import type { ShatterEvent, SnakeEngine } from '../game/engine';
import type { RoomTile, TrailSample } from '../types';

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

interface TileVisual {
  mesh: THREE.Mesh;
  mat: THREE.MeshLambertMaterial;
  obstacleMesh?: THREE.Mesh;
  crystalMesh?: THREE.Mesh;
  bridgeLine?: THREE.LineLoop;
  baseColor: number;
  flashColor: number;
}

interface SnakeSegmentVisual {
  group: THREE.Group;
  meshGeo: THREE.BufferGeometry;
  meshPos: Float32Array;
  lineGeo: THREE.BufferGeometry;
  linePos: Float32Array;
}

const MAX_SNAKE_SEGMENTS = 48;
const MAX_PARTICLES = 64;

export class SceneRenderer {
  public readonly renderer: THREE.WebGLRenderer | null = null;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public contextLost = false;

  private tileVisuals = new Map<string, TileVisual>();
  private letterMeshes = new Map<number, THREE.Group>();
  private tileGroup = new THREE.Group();
  private snakeGroup = new THREE.Group();
  private effectsGroup = new THREE.Group();

  private headMesh!: THREE.Mesh;
  private segmentPool: SnakeSegmentVisual[] = [];
  private activeOutlinePool: THREE.LineLoop[] = [];
  private voidRingPool: THREE.LineLoop[] = [];
  private transitionLinesGroup = new THREE.Group();
  private particles: ShatterParticle[] = [];

  private hexTileGeo: THREE.BufferGeometry;
  private obstacleGeo: THREE.BufferGeometry;
  private crystalGeo: THREE.BufferGeometry;
  private hexOutlineGeo: THREE.BufferGeometry;

  // Hoisted shared materials & scratch colors (zero per-frame allocations)
  private obstacleMat: THREE.MeshLambertMaterial;
  private crystalMatBlue: THREE.MeshLambertMaterial;
  private crystalMatSilver: THREE.MeshLambertMaterial;
  private whiteLineMat: THREE.LineBasicMaterial;
  private scratchBaseColor = new THREE.Color();
  private scratchFlashColor = new THREE.Color();
  private scratchEmissiveColor = new THREE.Color();

  private cameraYaw = 0;
  private animTime = 0;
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
    this.scene.fog = new THREE.Fog(0x000000, 12, 27);

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    const aspect = width / height;
    this.camera = new THREE.PerspectiveCamera(aspect < 0.8 ? 57 : 52, aspect, 0.1, 60);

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

    // Calibrated Three.js r174 lighting for crisp retro flat-shaded palette
    const ambient = new THREE.AmbientLight(0xffffff, 1.35);
    this.scene.add(ambient);

    const dirLight = new THREE.DirectionalLight(0xffffff, 2.2);
    dirLight.position.set(-7, 14, 9);
    this.scene.add(dirLight);

    this.scene.add(this.tileGroup);
    this.scene.add(this.snakeGroup);
    this.scene.add(this.effectsGroup);

    this.obstacleMat = new THREE.MeshLambertMaterial({
      color: 0x8c009e,
      emissive: 0x18001c,
      flatShading: true
    });
    this.crystalMatBlue = new THREE.MeshLambertMaterial({
      color: 0x4868ff,
      emissive: 0x2438b0,
      flatShading: true
    });
    this.crystalMatSilver = new THREE.MeshLambertMaterial({
      color: 0xf0f4ff,
      emissive: 0x8090c0,
      flatShading: true
    });
    this.whiteLineMat = new THREE.LineBasicMaterial({ color: 0xffffff });

    this.hexTileGeo = this.createFlatHexPrismGeometry(HEX_RADIUS * 0.9, 0.08, -0.08);
    // Extrude purple blocks from y = -0.08 to y = 0.86 so they sit flush in black void
    this.obstacleGeo = this.createFlatHexPrismGeometry(HEX_RADIUS * 0.9, 0.94, -0.08);
    this.crystalGeo = this.createCrystalFinGeometry();
    this.hexOutlineGeo = this.createFlatHexLoopGeometry(HEX_RADIUS * 0.95);

    this.buildSnakePool();
    this.buildActiveOutlinesAndRings();
    this.buildTransitionWireframes();
    this.buildParticlePool();
  }

  private createFlatHexPrismGeometry(
    radius: number,
    height: number,
    baseY: number
  ): THREE.BufferGeometry {
    // Flat-topped regular hexagon: vertices at 0, 60, 120, 180, 240, 300 deg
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
    // Rotate so extrusion lies along +Y [0..height] and flat face is in XZ plane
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

  private createCrystalFinGeometry(): THREE.BufferGeometry {
    // Swept-back triangular/wedge crystal blade matching ref_01 / ref_03 / ref_06
    const tip = [0, 0.62, 0.1];
    const fL = [-0.04, 0.02, -0.17];
    const fR = [0.04, 0.02, -0.17];
    const bL = [-0.04, 0.02, 0.17];
    const bR = [0.04, 0.02, 0.17];

    const tris: number[] = [];
    const pushTri = (a: number[], b: number[], c: number[]) => {
      tris.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    };

    // Left blade face
    pushTri(tip, bL, fL);
    // Right blade face
    pushTri(tip, fR, bR);
    // Leading edge bevel
    pushTri(tip, fL, fR);
    // Trailing edge bevel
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
      color: 0xff0808,
      emissive: 0x550000,
      flatShading: true
    });
    this.headMesh = new THREE.Mesh(headGeo, headMat);

    // Subtle white neck collar ring on the head
    const collarGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-0.26, 0.06, 0.34),
      new THREE.Vector3(0, 0.31, 0.34),
      new THREE.Vector3(0.26, 0.06, 0.34)
    ]);
    this.headMesh.add(new THREE.Line(collarGeo, this.whiteLineMat));
    this.snakeGroup.add(this.headMesh);

    // Articulated beveled spine segments deformed dynamically between front/back trail cross-sections
    const segMat = new THREE.MeshLambertMaterial({
      color: 0xe00000,
      emissive: 0x420000,
      flatShading: true
    });

    for (let i = 0; i < MAX_SNAKE_SEGMENTS; i++) {
      const group = new THREE.Group();
      // 6 triangles * 3 vertices * 3 floats = 54 floats
      const meshPos = new Float32Array(54);
      const meshGeo = new THREE.BufferGeometry();
      meshGeo.setAttribute('position', new THREE.BufferAttribute(meshPos, 3));
      const mesh = new THREE.Mesh(meshGeo, segMat);
      mesh.frustumCulled = false;
      group.add(mesh);

      // 5 line segments * 2 vertices * 3 floats = 30 floats
      const linePos = new Float32Array(30);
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

  private updateSegmentRibbon(
    vis: SnakeSegmentVisual,
    segIdx: number,
    front: TrailSample,
    back: TrailSample
  ): void {
    const taperF = Math.max(0.54, 1.0 - (segIdx / MAX_SNAKE_SEGMENTS) * 0.44);
    const taperB = Math.max(0.52, 1.0 - ((segIdx + 1) / MAX_SNAKE_SEGMENTS) * 0.44);

    const wF = 0.3 * taperF;
    const topWF = 0.14 * taperF;
    const hF = 0.24 * (0.75 + 0.25 * taperF);

    const wB = 0.3 * taperB;
    const topWB = 0.14 * taperB;
    const hB = 0.24 * (0.75 + 0.25 * taperB);

    const cosF = Math.cos(front.yaw);
    const sinF = Math.sin(front.yaw);
    const cosB = Math.cos(back.yaw);
    const sinB = Math.sin(back.yaw);

    // World-space cross-section corners (local +X right maps to (cos(yaw), sin(yaw)) in XZ)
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

    const yBase = 0.04;
    const yTopF = yBase + hF;
    const yTopB = yBase + hB;

    const mp = vis.meshPos;
    let o = 0;
    const setTri = (
      ax: number, ay: number, az: number,
      bx: number, by: number, bz: number,
      cx: number, cy: number, cz: number
    ) => {
      mp[o++] = ax; mp[o++] = ay; mp[o++] = az;
      mp[o++] = bx; mp[o++] = by; mp[o++] = bz;
      mp[o++] = cx; mp[o++] = cy; mp[o++] = cz;
    };

    // Top ridge plateau
    setTri(fTLx, yTopF, fTLz, bTLx, yTopB, bTLz, bTRx, yTopB, bTRz);
    setTri(fTLx, yTopF, fTLz, bTRx, yTopB, bTRz, fTRx, yTopF, fTRz);
    // Left bevel
    setTri(fBLx, yBase, fBLz, bBLx, yBase, bBLz, bTLx, yTopB, bTLz);
    setTri(fBLx, yBase, fBLz, bTLx, yTopB, bTLz, fTLx, yTopF, fTLz);
    // Right bevel
    setTri(fTRx, yTopF, fTRz, bTRx, yTopB, bTRz, bBRx, yBase, bBRz);
    setTri(fTRx, yTopF, fTRz, bBRx, yBase, bBRz, fBRx, yBase, fBRz);

    (vis.meshGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    vis.meshGeo.computeVertexNormals();

    // White collar seam + longitudinal side rim lines
    const lp = vis.linePos;
    const lineY = 0.012;
    let lo = 0;
    const setSeg = (
      ax: number, ay: number, az: number,
      bx: number, by: number, bz: number
    ) => {
      lp[lo++] = ax; lp[lo++] = ay; lp[lo++] = az;
      lp[lo++] = bx; lp[lo++] = by; lp[lo++] = bz;
    };

    setSeg(fBLx, yBase + lineY, fBLz, fTLx, yTopF + lineY, fTLz);
    setSeg(fTLx, yTopF + lineY, fTLz, fTRx, yTopF + lineY, fTRz);
    setSeg(fTRx, yTopF + lineY, fTRz, fBRx, yBase + lineY, fBRz);
    setSeg(fBLx, yBase + lineY, fBLz, bBLx, yBase + lineY, bBLz);
    setSeg(fBRx, yBase + lineY, fBRz, bBRx, yBase + lineY, bBRz);

    (vis.lineGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  private buildActiveOutlinesAndRings(): void {
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.LineBasicMaterial({
        color: i === 0 ? 0xffffff : 0xc0c0c0
      });
      const loop = new THREE.LineLoop(this.hexOutlineGeo, mat);
      loop.position.y = 0.025;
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

  private buildTransitionWireframes(): void {
    const lineMat = new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.85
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
      const speed = 2.0 + Math.random() * 4.2;
      p.mesh.position.set(ev.x, ev.y, ev.z);
      p.mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      p.mesh.scale.setScalar(0.8 + Math.random() * 0.8);
      p.mat.color.setHex(palette[spawned % palette.length]);
      p.vx = Math.cos(angle) * speed;
      p.vy = 2.4 + Math.random() * 3.8;
      p.vz = Math.sin(angle) * speed;
      p.rx = (Math.random() - 0.5) * 14;
      p.ry = (Math.random() - 0.5) * 14;
      p.maxLife = 0.45 + Math.random() * 0.35;
      p.life = p.maxLife;
      p.mesh.visible = true;
      spawned++;
      if (spawned >= ev.count) break;
    }
  }

  public resetTransientVisuals(): void {
    for (const p of this.particles) {
      p.life = 0;
      p.mesh.visible = false;
    }
    this.transitionLinesGroup.visible = false;
  }

  private getTileColors(tile: RoomTile): { base: number; flash: number } {
    if (tile.kind === 'path_blue') return { base: 0x0022c8, flash: 0xffffff };
    if (tile.kind === 'path_green') return { base: 0x188818, flash: 0xffffff };
    if (tile.kind === 'path_yellow') return { base: 0xc4c400, flash: 0xffffff };
    if (tile.kind === 'letter_pad') return { base: 0x1b961b, flash: 0xffffff };
    if (tile.kind === 'bridge') return { base: 0x2048e8, flash: 0xffffff };
    return tile.baseTheme === 'orange'
      ? { base: 0xc84c00, flash: 0xffffff }
      : { base: 0xaa0000, flash: 0xffffff };
  }

  private build3DLetterMesh(letter: string): THREE.Group {
    const group = new THREE.Group();
    const mat = new THREE.MeshLambertMaterial({
      color: 0x48d848,
      emissive: 0x145014,
      flatShading: true
    });

    // 5x7 voxel glyph patterns for S, N, A, K, E
    const patterns: Record<string, string[]> = {
      S: ['01110', '10001', '10000', '01110', '00001', '10001', '01110'],
      N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
      A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
      K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
      E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111']
    };
    const grid = patterns[letter] ?? patterns.A;
    const cell = 0.12;
    const boxGeo = new THREE.BoxGeometry(cell, cell, cell * 1.4);

    for (let row = 0; row < grid.length; row++) {
      for (let col = 0; col < grid[row].length; col++) {
        if (grid[row][col] === '1') {
          const voxel = new THREE.Mesh(boxGeo, mat);
          voxel.position.set((col - 2) * cell, (3.5 - row) * cell, 0);
          group.add(voxel);
        }
      }
    }
    return group;
  }

  private syncTilesWithEngine(engine: SnakeEngine): void {
    // Reconcile stale tiles (e.g. after restart from higher room)
    if (this.tileVisuals.size > engine.tiles.size) {
      for (const [k, vis] of this.tileVisuals.entries()) {
        if (!engine.tiles.has(k)) {
          this.tileGroup.remove(vis.mesh);
          vis.mat.dispose();
          if (vis.obstacleMesh) this.tileGroup.remove(vis.obstacleMesh);
          if (vis.crystalMesh) this.tileGroup.remove(vis.crystalMesh);
          if (vis.bridgeLine) this.tileGroup.remove(vis.bridgeLine);
          this.tileVisuals.delete(k);
        }
      }
    }

    // Reconcile stale 3D letters from higher rooms after restart
    if (this.letterMeshes.size > engine.letterPickups.size) {
      for (const [idx, group] of this.letterMeshes.entries()) {
        if (!engine.letterPickups.has(idx)) {
          this.tileGroup.remove(group);
          this.letterMeshes.delete(idx);
        }
      }
    }

    for (const tile of engine.tiles.values()) {
      let vis = this.tileVisuals.get(tile.key);
      const pos = hexToWorld(tile.q, tile.r);

      if (!vis) {
        const colors = this.getTileColors(tile);
        const mat = new THREE.MeshLambertMaterial({
          color: colors.base,
          flatShading: true
        });
        const mesh = new THREE.Mesh(this.hexTileGeo, mat);
        mesh.position.set(pos.x, 0, pos.z);
        if (tile.hasObstacle) {
          // Hide floor hex beneath purple blocks so no orange sliver peeks at the base
          mesh.visible = false;
        }

        let bridgeLine: THREE.LineLoop | undefined;
        if (tile.kind === 'bridge') {
          mesh.visible = false;
          const bMat = new THREE.LineBasicMaterial({ color: 0x6088ff });
          bridgeLine = new THREE.LineLoop(this.hexOutlineGeo, bMat);
          bridgeLine.position.set(pos.x, 0.01, pos.z);
          bridgeLine.visible = tile.tileUnlocked;
          this.tileGroup.add(bridgeLine);
        }
        this.tileGroup.add(mesh);

        let obstacleMesh: THREE.Mesh | undefined;
        if (tile.hasObstacle) {
          obstacleMesh = new THREE.Mesh(this.obstacleGeo, this.obstacleMat);
          obstacleMesh.position.set(pos.x, 0, pos.z);
          this.tileGroup.add(obstacleMesh);
        }

        let crystalMesh: THREE.Mesh | undefined;
        if (tile.crystalActive) {
          const useSilver = (Math.abs(tile.q + tile.r) % 2) === 1;
          crystalMesh = new THREE.Mesh(
            this.crystalGeo,
            useSilver ? this.crystalMatSilver : this.crystalMatBlue
          );
          crystalMesh.position.set(pos.x, 0.04, pos.z);
          this.tileGroup.add(crystalMesh);
        }

        vis = {
          mesh,
          mat,
          obstacleMesh,
          crystalMesh,
          bridgeLine,
          baseColor: colors.base,
          flashColor: colors.flash
        };
        this.tileVisuals.set(tile.key, vis);
      }

      // Update dynamic flash / crystal / bridge visibility
      if (tile.kind === 'bridge') {
        if (vis.bridgeLine) {
          vis.bridgeLine.visible = tile.tileUnlocked;
        }
      } else if (!tile.hasObstacle) {
        this.scratchBaseColor.setHex(vis.baseColor);
        if (tile.flashTimer > 0) {
          const f = Math.min(1, tile.flashTimer);
          this.scratchFlashColor.setHex(vis.flashColor);
          this.scratchBaseColor.lerp(this.scratchFlashColor, f);
          this.scratchEmissiveColor.setHex(0xffffff).multiplyScalar(f * 0.85);
          vis.mat.emissive.copy(this.scratchEmissiveColor);
        } else {
          vis.mat.emissive.setHex(0x000000);
        }
        vis.mat.color.copy(this.scratchBaseColor);
      }

      if (vis.crystalMesh) {
        vis.crystalMesh.visible = tile.crystalActive;
        if (tile.crystalActive) {
          vis.crystalMesh.rotation.y = this.animTime * 2.2 + tile.r * 0.4;
          vis.crystalMesh.position.y = 0.05 + Math.sin(this.animTime * 4 + tile.q) * 0.03;
        }
      }
    }

    // Sync rotating 3D Letter Pickups
    for (const [roomIdx, pickup] of engine.letterPickups.entries()) {
      let group = this.letterMeshes.get(roomIdx);
      if (!group) {
        group = this.build3DLetterMesh(pickup.letter);
        const pos = hexToWorld(pickup.q, pickup.r);
        group.position.set(pos.x, 0.56, pos.z);
        this.tileGroup.add(group);
        this.letterMeshes.set(roomIdx, group);
      }
      group.visible = !pickup.collected;
      if (!pickup.collected) {
        group.rotation.y = this.animTime * 2.4;
        group.position.y = 0.58 + Math.sin(this.animTime * 3.5) * 0.06;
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

    // Position snake head & seamless articulated ribbon segments
    this.headMesh.position.set(engine.headWorld.x, 0.02, engine.headWorld.z);
    this.headMesh.rotation.y = -engine.headWorld.yaw;

    const crossSections = engine.sampleRibbonCrossSections();
    for (let i = 0; i < this.segmentPool.length; i++) {
      const seg = this.segmentPool[i];
      if (i + 1 < crossSections.length) {
        seg.group.visible = true;
        this.updateSegmentRibbon(seg, i, crossSections[i], crossSections[i + 1]);
      } else {
        seg.group.visible = false;
      }
    }

    // Active tile white wireframe outlines beneath snake
    for (let i = 0; i < this.activeOutlinePool.length; i++) {
      const loop = this.activeOutlinePool[i];
      const key = engine.activeTileKeys[i];
      if (key) {
        const tile = engine.tiles.get(key);
        if (tile) {
          const p = hexToWorld(tile.q, tile.r);
          loop.position.set(p.x, 0.03, p.z);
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
        ring.position.set(engine.headWorld.x, 0.015, engine.headWorld.z);
        ring.scale.set(scale, 1, scale);
        (ring.material as THREE.LineBasicMaterial).opacity = 1 - phase * 0.75;
      } else {
        ring.visible = false;
      }
    }

    // Room transition wireframe lines
    if (engine.roomTransitionTimer > 0) {
      this.transitionLinesGroup.visible = true;
      const t = 1 - engine.roomTransitionTimer / 1.4;
      this.transitionLinesGroup.position.set(
        engine.headWorld.x,
        0.4,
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

    // Trailing chase camera matching ref_01..ref_11
    this.cameraYaw = lerpAngle(
      this.cameraYaw,
      engine.headWorld.yaw,
      1 - Math.exp(-4.6 * Math.max(dt, 0.001))
    );

    const backDist = 5.1;
    const camHeight = 3.7;
    const fwdX = Math.sin(this.cameraYaw);
    const fwdZ = -Math.cos(this.cameraYaw);

    let shakeX = 0;
    let shakeY = 0;
    if (engine.screenShake > 0) {
      shakeX = (Math.random() - 0.5) * 0.32 * engine.screenShake;
      shakeY = (Math.random() - 0.5) * 0.28 * engine.screenShake;
    }

    this.camera.position.set(
      engine.headWorld.x - fwdX * backDist + shakeX,
      camHeight + shakeY,
      engine.headWorld.z - fwdZ * backDist
    );
    this.camera.lookAt(
      engine.headWorld.x + fwdX * 2.35,
      0.18,
      engine.headWorld.z + fwdZ * 2.35
    );

    if (this.renderer && !this.contextLost) {
      this.renderer.render(this.scene, this.camera);
    }
  }
}
