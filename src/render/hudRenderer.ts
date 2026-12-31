import type { GpsSnapshot, HudSnapshot, PowerUpKind } from '../types';

type Polyline = ReadonlyArray<readonly [number, number]>;
interface HollowGlyph {
  loops: Polyline[];
  open?: Polyline[];
}

export type TitleHitAction =
  | 'start'
  | 'room_prev'
  | 'room_next'
  | 'room_select'
  | 'mode_toggle'
  | 'high_scores'
  | 'instructions'
  | 'back';

interface HitBox<T> {
  x: number;
  y: number;
  w: number;
  h: number;
  action: T;
}

const GLYPHS: Record<string, HollowGlyph> = {
  '0': {
    loops: [
      [
        [0.4, 0],
        [4.6, 0],
        [5, 0.4],
        [5, 6.6],
        [4.6, 7],
        [0.4, 7],
        [0, 6.6],
        [0, 0.4]
      ],
      [
        [1.4, 1.3],
        [3.6, 1.3],
        [3.6, 5.7],
        [1.4, 5.7]
      ]
    ]
  },
  '1': {
    loops: [
      [
        [1.2, 0],
        [3.4, 0],
        [3.4, 5.7],
        [4.6, 5.7],
        [4.6, 7],
        [0.4, 7],
        [0.4, 5.7],
        [1.8, 5.7],
        [1.8, 1.4],
        [0.8, 1.4],
        [0.8, 0.4]
      ]
    ]
  },
  '2': {
    loops: [
      [
        [0, 0.4],
        [0.4, 0],
        [4.6, 0],
        [5, 0.4],
        [5, 3.8],
        [4.6, 4.2],
        [1.5, 4.2],
        [1.5, 5.6],
        [5, 5.6],
        [5, 7],
        [0, 7],
        [0, 3.2],
        [0.4, 2.8],
        [3.5, 2.8],
        [3.5, 1.4],
        [0, 1.4]
      ]
    ]
  },
  '3': {
    loops: [
      [
        [0, 0],
        [4.6, 0],
        [5, 0.4],
        [5, 6.6],
        [4.6, 7],
        [0, 7],
        [0, 5.6],
        [3.5, 5.6],
        [3.5, 4.1],
        [1.2, 4.1],
        [1.2, 2.8],
        [3.5, 2.8],
        [3.5, 1.4],
        [0, 1.4]
      ]
    ]
  },
  '4': {
    loops: [
      [
        [0, 0],
        [1.5, 0],
        [1.5, 2.8],
        [3.5, 2.8],
        [3.5, 0],
        [5, 0],
        [5, 7],
        [3.5, 7],
        [3.5, 4.2],
        [0.4, 4.2],
        [0, 3.8]
      ]
    ]
  },
  '5': {
    loops: [
      [
        [0.4, 0],
        [5, 0],
        [5, 1.4],
        [1.5, 1.4],
        [1.5, 2.8],
        [4.6, 2.8],
        [5, 3.2],
        [5, 6.6],
        [4.6, 7],
        [0, 7],
        [0, 5.6],
        [3.5, 5.6],
        [3.5, 4.2],
        [0.4, 4.2],
        [0, 3.8]
      ]
    ]
  },
  '6': {
    loops: [
      [
        [0.4, 0],
        [4.8, 0],
        [4.8, 1.4],
        [1.5, 1.4],
        [1.5, 2.8],
        [4.6, 2.8],
        [5, 3.2],
        [5, 6.6],
        [4.6, 7],
        [0.4, 7],
        [0, 6.6],
        [0, 0.4]
      ],
      [
        [1.5, 4.1],
        [3.5, 4.1],
        [3.5, 5.7],
        [1.5, 5.7]
      ]
    ]
  },
  '7': {
    loops: [
      [
        [0, 0],
        [4.6, 0],
        [5, 0.4],
        [5, 7],
        [3.4, 7],
        [3.4, 1.4],
        [0, 1.4]
      ]
    ]
  },
  '8': {
    loops: [
      [
        [0.4, 0],
        [4.6, 0],
        [5, 0.4],
        [5, 6.6],
        [4.6, 7],
        [0.4, 7],
        [0, 6.6],
        [0, 0.4]
      ],
      [
        [1.4, 1.2],
        [3.6, 1.2],
        [3.6, 2.8],
        [1.4, 2.8]
      ],
      [
        [1.4, 4.1],
        [3.6, 4.1],
        [3.6, 5.8],
        [1.4, 5.8]
      ]
    ]
  },
  '9': {
    loops: [
      [
        [0.4, 0],
        [4.6, 0],
        [5, 0.4],
        [5, 6.6],
        [4.6, 7],
        [0.2, 7],
        [0.2, 5.6],
        [3.5, 5.6],
        [3.5, 4.2],
        [0.4, 4.2],
        [0, 3.8],
        [0, 0.4]
      ],
      [
        [1.4, 1.3],
        [3.6, 1.3],
        [3.6, 2.9],
        [1.4, 2.9]
      ]
    ]
  },
  X: {
    loops: [
      [
        [0, 0],
        [1.5, 0],
        [2.5, 2.1],
        [3.5, 0],
        [5, 0],
        [3.3, 3.5],
        [5, 7],
        [3.5, 7],
        [2.5, 4.8],
        [1.5, 7],
        [0, 7],
        [1.7, 3.5]
      ]
    ]
  },
  x: {
    loops: [
      [
        [0, 1.6],
        [1.4, 1.6],
        [2.5, 3.2],
        [3.6, 1.6],
        [5, 1.6],
        [3.3, 4.3],
        [5, 7],
        [3.6, 7],
        [2.5, 5.3],
        [1.4, 7],
        [0, 7],
        [1.7, 4.3]
      ]
    ]
  },
  S: {
    loops: [
      [
        [0.4, 0],
        [4.8, 0],
        [4.8, 1.4],
        [1.5, 1.4],
        [1.5, 2.8],
        [4.6, 2.8],
        [5, 3.2],
        [5, 6.6],
        [4.6, 7],
        [0.2, 7],
        [0.2, 5.6],
        [3.5, 5.6],
        [3.5, 4.2],
        [0.4, 4.2],
        [0, 3.8],
        [0, 0.4]
      ]
    ]
  },
  N: {
    loops: [
      [
        [0, 0],
        [1.5, 0],
        [3.5, 3.9],
        [3.5, 0],
        [5, 0],
        [5, 7],
        [3.5, 7],
        [1.5, 3.1],
        [1.5, 7],
        [0, 7]
      ]
    ]
  },
  A: {
    loops: [
      [
        [0.6, 0],
        [4.4, 0],
        [5, 0.7],
        [5, 7],
        [3.5, 7],
        [3.5, 4.8],
        [1.5, 4.8],
        [1.5, 7],
        [0, 7],
        [0, 0.7]
      ],
      [
        [1.5, 1.4],
        [3.5, 1.4],
        [3.5, 3.4],
        [1.5, 3.4]
      ]
    ]
  },
  K: {
    loops: [
      [
        [0, 0],
        [1.5, 0],
        [1.5, 2.7],
        [3.5, 0],
        [5, 0],
        [2.9, 3.4],
        [5, 7],
        [3.5, 7],
        [1.5, 4.1],
        [1.5, 7],
        [0, 7]
      ]
    ]
  },
  E: {
    loops: [
      [
        [0, 0],
        [4.8, 0],
        [4.8, 1.4],
        [1.5, 1.4],
        [1.5, 2.8],
        [4.1, 2.8],
        [4.1, 4.2],
        [1.5, 4.2],
        [1.5, 5.6],
        [4.8, 5.6],
        [4.8, 7],
        [0, 7]
      ]
    ]
  },
  B: {
    loops: [
      [
        [0, 0],
        [4.4, 0],
        [5, 0.5],
        [5, 3],
        [4.2, 3.5],
        [5, 4],
        [5, 6.5],
        [4.4, 7],
        [0, 7]
      ],
      [
        [1.5, 1.3],
        [3.5, 1.3],
        [3.5, 2.8],
        [1.5, 2.8]
      ],
      [
        [1.5, 4.2],
        [3.5, 4.2],
        [3.5, 5.7],
        [1.5, 5.7]
      ]
    ]
  },
  C: {
    loops: [
      [
        [0.4, 0],
        [4.8, 0],
        [4.8, 1.4],
        [1.5, 1.4],
        [1.5, 5.6],
        [4.8, 5.6],
        [4.8, 7],
        [0.4, 7],
        [0, 6.6],
        [0, 0.4]
      ]
    ]
  },
  D: {
    loops: [
      [
        [0, 0],
        [4.2, 0],
        [5, 0.8],
        [5, 6.2],
        [4.2, 7],
        [0, 7]
      ],
      [
        [1.5, 1.4],
        [3.5, 1.4],
        [3.5, 5.6],
        [1.5, 5.6]
      ]
    ]
  },
  F: {
    loops: [
      [
        [0, 0],
        [4.8, 0],
        [4.8, 1.4],
        [1.5, 1.4],
        [1.5, 2.9],
        [4.1, 2.9],
        [4.1, 4.3],
        [1.5, 4.3],
        [1.5, 7],
        [0, 7]
      ]
    ]
  },
  G: {
    loops: [
      [
        [0.4, 0],
        [4.8, 0],
        [4.8, 1.4],
        [1.5, 1.4],
        [1.5, 5.6],
        [3.5, 5.6],
        [3.5, 4.2],
        [2.5, 4.2],
        [2.5, 2.8],
        [5, 2.8],
        [5, 6.6],
        [4.6, 7],
        [0.4, 7],
        [0, 6.6],
        [0, 0.4]
      ]
    ]
  },
  H: {
    loops: [
      [
        [0, 0],
        [1.5, 0],
        [1.5, 2.8],
        [3.5, 2.8],
        [3.5, 0],
        [5, 0],
        [5, 7],
        [3.5, 7],
        [3.5, 4.2],
        [1.5, 4.2],
        [1.5, 7],
        [0, 7]
      ]
    ]
  },
  I: {
    loops: [
      [
        [0.6, 0],
        [4.4, 0],
        [4.4, 1.4],
        [3.2, 1.4],
        [3.2, 5.6],
        [4.4, 5.6],
        [4.4, 7],
        [0.6, 7],
        [0.6, 5.6],
        [1.8, 5.6],
        [1.8, 1.4],
        [0.6, 1.4]
      ]
    ]
  },
  J: {
    loops: [
      [
        [2.8, 0],
        [4.4, 0],
        [4.4, 6.4],
        [3.8, 7],
        [0.6, 7],
        [0, 6.4],
        [0, 4.6],
        [1.5, 4.6],
        [1.5, 5.6],
        [2.8, 5.6]
      ]
    ]
  },
  L: {
    loops: [
      [
        [0, 0],
        [1.5, 0],
        [1.5, 5.6],
        [4.8, 5.6],
        [4.8, 7],
        [0, 7]
      ]
    ]
  },
  M: {
    loops: [
      [
        [0, 0],
        [1.5, 0],
        [2.5, 2.6],
        [3.5, 0],
        [5, 0],
        [5, 7],
        [3.6, 7],
        [3.6, 2.8],
        [2.5, 5.1],
        [1.4, 2.8],
        [1.4, 7],
        [0, 7]
      ]
    ]
  },
  O: {
    loops: [
      [
        [0.4, 0],
        [4.6, 0],
        [5, 0.4],
        [5, 6.6],
        [4.6, 7],
        [0.4, 7],
        [0, 6.6],
        [0, 0.4]
      ],
      [
        [1.4, 1.3],
        [3.6, 1.3],
        [3.6, 5.7],
        [1.4, 5.7]
      ]
    ]
  },
  P: {
    loops: [
      [
        [0, 0],
        [4.6, 0],
        [5, 0.4],
        [5, 3.8],
        [4.6, 4.2],
        [1.5, 4.2],
        [1.5, 7],
        [0, 7]
      ],
      [
        [1.5, 1.3],
        [3.5, 1.3],
        [3.5, 2.9],
        [1.5, 2.9]
      ]
    ]
  },
  Q: {
    loops: [
      [
        [0.4, 0],
        [4.6, 0],
        [5, 0.4],
        [5, 6],
        [4.2, 6.6],
        [5, 7],
        [3.4, 7],
        [2.8, 6.6],
        [0.4, 6.6],
        [0, 6.2],
        [0, 0.4]
      ],
      [
        [1.4, 1.3],
        [3.6, 1.3],
        [3.6, 5.2],
        [1.4, 5.2]
      ]
    ]
  },
  R: {
    loops: [
      [
        [0, 0],
        [4.6, 0],
        [5, 0.4],
        [5, 3.6],
        [4.2, 4.1],
        [5, 7],
        [3.4, 7],
        [2.7, 4.2],
        [1.5, 4.2],
        [1.5, 7],
        [0, 7]
      ],
      [
        [1.5, 1.3],
        [3.5, 1.3],
        [3.5, 2.9],
        [1.5, 2.9]
      ]
    ]
  },
  T: {
    loops: [
      [
        [0, 0],
        [5, 0],
        [5, 1.4],
        [3.2, 1.4],
        [3.2, 7],
        [1.8, 7],
        [1.8, 1.4],
        [0, 1.4]
      ]
    ]
  },
  U: {
    loops: [
      [
        [0, 0],
        [1.5, 0],
        [1.5, 5.6],
        [3.5, 5.6],
        [3.5, 0],
        [5, 0],
        [5, 6.6],
        [4.6, 7],
        [0.4, 7],
        [0, 6.6]
      ]
    ]
  },
  V: {
    loops: [
      [
        [0, 0],
        [1.5, 0],
        [2.5, 4.9],
        [3.5, 0],
        [5, 0],
        [3.2, 7],
        [1.8, 7]
      ]
    ]
  },
  W: {
    loops: [
      [
        [0, 0],
        [1.4, 0],
        [1.9, 4.6],
        [2.5, 2.4],
        [3.1, 4.6],
        [3.6, 0],
        [5, 0],
        [4.1, 7],
        [2.9, 7],
        [2.5, 5.2],
        [2.1, 7],
        [0.9, 7]
      ]
    ]
  },
  Y: {
    loops: [
      [
        [0, 0],
        [1.5, 0],
        [2.5, 2.7],
        [3.5, 0],
        [5, 0],
        [3.2, 4.1],
        [3.2, 7],
        [1.8, 7],
        [1.8, 4.1]
      ]
    ]
  },
  Z: {
    loops: [
      [
        [0, 0],
        [5, 0],
        [5, 1.4],
        [1.8, 5.6],
        [5, 5.6],
        [5, 7],
        [0, 7],
        [0, 5.6],
        [3.2, 1.4],
        [0, 1.4]
      ]
    ]
  },
  '/': {
    loops: [
      [
        [3.4, 0],
        [4.8, 0],
        [1.6, 7],
        [0.2, 7]
      ]
    ]
  },
  '+': {
    loops: [
      [
        [1.8, 1],
        [3.2, 1],
        [3.2, 2.8],
        [4.8, 2.8],
        [4.8, 4.2],
        [3.2, 4.2],
        [3.2, 6],
        [1.8, 6],
        [1.8, 4.2],
        [0.2, 4.2],
        [0.2, 2.8],
        [1.8, 2.8]
      ]
    ]
  },
  '-': {
    loops: [
      [
        [0.4, 2.8],
        [4.6, 2.8],
        [4.6, 4.2],
        [0.4, 4.2]
      ]
    ]
  },
  ':': {
    loops: [
      [
        [1.7, 1.3],
        [3.3, 1.3],
        [3.3, 2.7],
        [1.7, 2.7]
      ],
      [
        [1.7, 4.5],
        [3.3, 4.5],
        [3.3, 5.9],
        [1.7, 5.9]
      ]
    ]
  },
  '!': {
    loops: [
      [
        [1.8, 0],
        [3.2, 0],
        [3.0, 4.6],
        [2.0, 4.6]
      ],
      [
        [1.7, 5.5],
        [3.3, 5.5],
        [3.3, 7],
        [1.7, 7]
      ]
    ]
  },
  '<': {
    loops: [
      [
        [4.0, 0.8],
        [4.0, 2.2],
        [2.0, 3.5],
        [4.0, 4.8],
        [4.0, 6.2],
        [0.6, 3.5]
      ]
    ]
  },
  '>': {
    loops: [
      [
        [1.0, 0.8],
        [4.4, 3.5],
        [1.0, 6.2],
        [1.0, 4.8],
        [3.0, 3.5],
        [1.0, 2.2]
      ]
    ]
  }
};

export type GameOverHitAction = 'retry' | 'menu';
export type PauseMenuHitAction = 'resume' | 'retry' | 'menu';

export class HudRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private titleHitboxes: HitBox<TitleHitAction>[] = [];
  private gameOverHitboxes: HitBox<GameOverHitAction>[] = [];
  private pauseMenuHitboxes: HitBox<PauseMenuHitAction>[] = [];
  private pauseHitbox: { x: number; y: number; w: number; h: number } | null = null;
  private muteHitbox: { x: number; y: number; w: number; h: number } | null = null;

  constructor(container: HTMLElement) {
    this.canvas = document.createElement('canvas');
    this.canvas.id = 'hud-canvas';
    const ctx = this.canvas.getContext('2d');
    if (!ctx) {
      throw new Error('2D canvas context unavailable');
    }
    this.ctx = ctx;
    container.appendChild(this.canvas);
    this.resize(container.clientWidth, container.clientHeight);
  }

  public resize(width: number, height: number): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, width);
    const h = Math.max(1, height);
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public hitTestTitleAction(x: number, y: number): TitleHitAction | null {
    for (const box of this.titleHitboxes) {
      if (x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h) {
        return box.action;
      }
    }
    return null;
  }

  public hitTestGameOverAction(x: number, y: number): GameOverHitAction | null {
    for (const box of this.gameOverHitboxes) {
      if (x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h) {
        return box.action;
      }
    }
    return null;
  }

  public hitTestPauseMenuAction(x: number, y: number): PauseMenuHitAction | null {
    for (const box of this.pauseMenuHitboxes) {
      if (x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h) {
        return box.action;
      }
    }
    return null;
  }

  public hitTestPauseButton(x: number, y: number): boolean {
    if (!this.pauseHitbox) return false;
    const b = this.pauseHitbox;
    return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
  }

  public hitTestMuteButton(x: number, y: number): boolean {
    if (!this.muteHitbox) return false;
    const b = this.muteHitbox;
    return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
  }

  private drawHollowText(
    text: string,
    x: number,
    y: number,
    charH: number,
    strokeStyle: string,
    lineWidth = 1.6,
    align: 'left' | 'center' | 'right' = 'left',
    letterSpacing = 0.22
  ): void {
    const ctx = this.ctx;
    const charW = charH * (5 / 7);
    const step = charW * (1 + letterSpacing);
    const totalW = text.length > 0 ? (text.length - 1) * step + charW : 0;

    let cursorX = x;
    if (align === 'center') cursorX -= totalW / 2;
    else if (align === 'right') cursorX -= totalW;

    ctx.save();
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.lineJoin = 'miter';
    ctx.lineCap = 'square';

    const sx = charW / 5;
    const sy = charH / 7;

    for (let i = 0; i < text.length; i++) {
      const rawCh = text[i];
      if (rawCh === ' ') {
        cursorX += step;
        continue;
      }
      const glyph = GLYPHS[rawCh] ?? GLYPHS[rawCh.toUpperCase()];
      if (glyph) {
        ctx.beginPath();
        for (const loop of glyph.loops) {
          for (let p = 0; p < loop.length; p++) {
            const px = cursorX + loop[p][0] * sx;
            const py = y + loop[p][1] * sy;
            if (p === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
        }
        ctx.stroke();
      } else {
        ctx.font = `bold ${Math.round(charH)}px monospace`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.strokeText(rawCh.toUpperCase(), cursorX, y);
      }
      cursorX += step;
    }
    ctx.restore();
  }

  public render(snap: HudSnapshot, width: number, height: number): void {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, width, height);
    this.titleHitboxes = [];
    this.gameOverHitboxes = [];
    this.pauseMenuHitboxes = [];
    this.pauseHitbox = null;
    this.muteHitbox = null;

    const minDim = Math.min(width, height);
    const padX = Math.max(12, Math.round(width * 0.032));
    const topY = Math.max(14, Math.round(height * 0.032));

    const scoreH = Math.max(22, Math.min(40, Math.round(minDim * 0.068)));
    const smallH = Math.max(14, Math.round(scoreH * 0.62));
    const multH = Math.max(16, Math.round(scoreH * 0.68));
    const lineW = Math.max(1.3, scoreH * 0.055);

    if (snap.phase === 'title') {
      this.drawNGageTitleMenu(snap, width, height, minDim);
      return;
    }

    // 1. Top-Left: Labeled Combo/Gems counter + Path Value + Countdown Timer + Extra Lives below it
    this.drawHollowText(`${snap.comboCounter} GEMS`, padX, topY + 2, smallH * 0.88, '#FFFFFF', lineW * 0.85, 'left', 0.14);
    this.drawHollowText(`PATH ${snap.pathValue}`, padX, topY + smallH + 10, smallH * 0.78, '#C8D8FF', lineW * 0.8, 'left', 0.14);
    const secs = Math.max(0, Math.ceil(snap.levelTimer));
    const mm = String(Math.floor(secs / 60)).padStart(2, '0');
    const ss = String(secs % 60).padStart(2, '0');
    const timerColor = secs <= 15 ? '#FF5050' : '#88E0FF';
    this.drawHollowText(`TIME ${mm}:${ss}`, padX, topY + smallH * 2 + 18, Math.max(10, Math.round(smallH * 0.72)), timerColor, 1.1, 'left', 0.12);
    if (snap.lives > 1) {
      this.drawHollowText(`LIFE +${snap.lives - 1}`, padX, topY + smallH * 2.85 + 24, Math.max(10, Math.round(smallH * 0.68)), '#58FF68', 1.1, 'left', 0.1);
    }

    // 2. Top-Center: 6-digit zero-padded Score + blue Evolution Bar directly beneath
    const scoreStr = String(Math.min(999999, Math.max(0, Math.floor(snap.score)))).padStart(6, '0');
    this.drawHollowText(scoreStr, width * 0.5, topY, scoreH, '#FFFFFF', lineW, 'center', 0.24);

    const barW = Math.min(width * 0.52, scoreH * 8.0);
    const barH = Math.max(6, Math.round(scoreH * 0.22));
    const barX = (width - barW) * 0.5;
    const barY = topY + scoreH + 6;

    ctx.save();
    ctx.fillStyle = '#0A1848';
    ctx.fillRect(barX, barY, barW, barH);
    const fillRatio = Math.max(0, Math.min(1, snap.evolutionProgress));
    if (fillRatio > 0) {
      ctx.fillStyle = snap.exitUnlocked ? '#88B8FF' : '#4070FF';
      ctx.fillRect(barX + 1, barY + 1, Math.max(2, (barW - 2) * fillRatio), barH - 2);
    }
    ctx.strokeStyle = snap.exitUnlocked ? '#FFFFFF' : '#183898';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(barX, barY, barW, barH);
    ctx.restore();

    // 3. Top-Right: Uppercase Multiplier (X1..X20) moved beside score during gameplay
    const scoreCharW = scoreH * (5 / 7);
    const scoreTotalW = (scoreStr.length - 1) * scoreCharW * 1.24 + scoreCharW;
    const multX = Math.min(width - padX - 42, width * 0.5 + scoreTotalW * 0.5 + Math.max(10, Math.round(scoreH * 0.35)));
    this.drawHollowText(
      `X${snap.multiplier}`,
      multX,
      topY + Math.round((scoreH - multH) * 0.5),
      multH,
      snap.multiplier > 1 ? '#FFE878' : '#FFFFFF',
      lineW * 0.95,
      'left',
      0.16
    );

    // 3b. Compact Pause [||] & always-clickable Mute/Unmute button in top-right corner
    if (snap.phase === 'playing' || snap.phase === 'paused') {
      const btnSize = Math.max(24, Math.min(34, Math.round(minDim * 0.056)));
      const btnX = width - padX - btnSize;
      const btnY = topY + 2;
      this.drawPauseButton(btnX, btnY, btnSize, snap.phase === 'paused');
      this.pauseHitbox = { x: btnX - 6, y: btnY - 6, w: btnSize + 12, h: btnSize + 12 };

      const muteX = btnX - btnSize - 8;
      this.drawMuteIcon(muteX, btnY, btnSize, snap.audioMuted);
      this.muteHitbox = { x: muteX - 6, y: btnY - 6, w: btnSize + 12, h: btnSize + 12 };
    } else {
      const iconSize = Math.max(20, Math.min(28, Math.round(minDim * 0.05)));
      const muteX = width - padX - iconSize;
      const muteY = topY + 2;
      this.drawMuteIcon(muteX, muteY, iconSize, snap.audioMuted);
      this.muteHitbox = { x: muteX - 6, y: muteY - 6, w: iconSize + 12, h: iconSize + 12 };
    }

    // 4. Bottom-Left: Circular Sonar / Radar Dial + Compact GPS Minimap & Snake Size readout above it
    const dialRadius = Math.max(20, Math.min(34, Math.round(minDim * 0.056)));
    const dialX = padX + dialRadius;
    const dialY = height - padX - dialRadius;
    this.drawRadarDial(dialX, dialY, dialRadius, snap.radarAngle, snap.objectiveBearing);

    if (snap.gps && (snap.phase === 'playing' || snap.phase === 'paused')) {
      const mapSize = Math.max(62, Math.min(92, Math.round(minDim * 0.165)));
      const mapX = padX;
      const mapY = dialY - dialRadius - mapSize - 22;
      this.drawGpsMinimap(mapX, mapY, mapSize, snap.gps);
    }

    if (snap.activePowerUp) {
      const boxSize = Math.round(dialRadius * 1.9);
      const boxX = dialX + dialRadius + 10;
      const boxY = dialY - boxSize * 0.5;
      this.drawPowerUpSlot(boxX, boxY, boxSize, snap.activePowerUp.kind, snap.activePowerUp.remaining, snap.activePowerUp.duration);
    } else if (snap.storedUtility && (snap.phase === 'playing' || snap.phase === 'paused')) {
      const utilLabel =
        snap.storedUtility === 'tunnel' ? 'F/7 TUNNEL' : snap.storedUtility === 'hyperspace' ? 'F/7 WARP' : 'F/7 SHIELD';
      this.drawHollowText(
        utilLabel,
        dialX + dialRadius + 12,
        dialY - 6,
        Math.max(10, Math.round(smallH * 0.68)),
        '#48E8FF',
        1.1,
        'left',
        0.1
      );
    }

    // 5. Bottom-Right: Slanted 3D Gold-trimmed 4-segment Blue Boost Meter (amber-red low-energy warning)
    const meterW = Math.max(88, Math.min(156, Math.round(minDim * 0.25)));
    const meterH = Math.max(14, Math.round(meterW * 0.16));
    const meterX = width - padX - meterW;
    const meterY = height - padX - meterH - 6;
    this.drawBoostMeter(meterX, meterY, meterW, meterH, snap.boostEnergy);

    // 6. Priority Toast Queue (ONLY 1 active center gameplay toast at a time — never pile up; toggles go to corner pill)
    if (snap.phase === 'playing') {
      const activePopups = snap.popups;
      const isCornerNotice = (text: string) => text === 'CAM' || text === 'GRID' || text === 'MODE';
      const cornerPopup = [...activePopups].reverse().find((p) => isCornerNotice(p.text));
      const mainPopup = [...activePopups].reverse().find((p) => !isCornerNotice(p.text));

      if (cornerPopup) {
        const cAlpha = Math.max(0.2, 1 - cornerPopup.age / cornerPopup.duration);
        const label = cornerPopup.subText ? `${cornerPopup.text}: ${cornerPopup.subText}` : cornerPopup.text;
        const cH = Math.max(10, Math.round(smallH * 0.65));
        this.drawHollowText(
          label,
          width - padX,
          topY + Math.max(30, Math.round(minDim * 0.068)) + 8,
          cH,
          `rgba(136, 224, 255, ${cAlpha.toFixed(2)})`,
          1.1,
          'right',
          0.1
        );
      }

      if (snap.snakesBannerTimer > 0) {
        // 7. S N A K E S Letter Pickup Wireframe Cascade (takes priority over regular center toast)
        this.drawSnakesCascade(width, height, snap.activeLetterIndex, snap.snakesBannerTimer);
      } else if (mainPopup) {
        const alpha = Math.max(0.18, 1 - mainPopup.age / mainPopup.duration);
        const px = width * 0.5;
        const py = height * 0.36 + mainPopup.screenOffsetY * 0.65;
        const stroke = `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
        const mainH = Math.max(18, Math.round(scoreH * 0.78));
        this.drawHollowText(mainPopup.text, px, py, mainH, stroke, lineW * 0.95, 'center', 0.18);
        if (mainPopup.subText) {
          this.drawHollowText(mainPopup.subText, px, py + mainH + 4, mainH * 0.76, stroke, lineW * 0.85, 'center', 0.16);
        }
        if (mainPopup.multText) {
          this.drawHollowText(
            mainPopup.multText,
            px,
            py + mainH * 1.7 + 8,
            mainH * 0.72,
            `rgba(255, 232, 120, ${alpha.toFixed(2)})`,
            lineW * 0.85,
            'center',
            0.14
          );
        }
      }
    }

    // 8. Room Clear / Bridge Open guidance
    if (snap.phase === 'playing') {
      if (snap.roomTransitionTimer > 0) {
        const pulse = Math.min(1, snap.roomTransitionTimer);
        this.drawHollowText(
          `ROOM ${snap.roomNumber} ${snap.roomName}`,
          width * 0.5,
          barY + barH + 10,
          Math.max(12, Math.round(smallH * 0.82)),
          `rgba(255, 255, 255, ${pulse.toFixed(2)})`,
          1.3,
          'center',
          0.16
        );
      } else if (snap.classicMode) {
        this.drawHollowText(
          `STAGE ${snap.roomNumber}/42`,
          width * 0.5,
          barY + barH + 10,
          Math.max(11, Math.round(smallH * 0.72)),
          '#FFE878',
          1.1,
          'center',
          0.14
        );
      } else if (snap.exitUnlocked) {
        const pulse = 0.65 + 0.35 * Math.sin(performance.now() * 0.008);
        this.drawHollowText(
          'BRIDGE OPEN',
          width * 0.5,
          barY + barH + 10,
          Math.max(12, Math.round(smallH * 0.82)),
          `rgba(180, 220, 255, ${pulse.toFixed(2)})`,
          1.2,
          'center',
          0.18
        );
      } else if (snap.surfaceSide === -1) {
        this.drawHollowText(
          'UNDERSIDE',
          width * 0.5,
          barY + barH + 10,
          Math.max(11, Math.round(smallH * 0.78)),
          '#88E8FF',
          1.2,
          'center',
          0.18
        );
      }
    }

    // 9. Pause & Game Over Overlays
    if (snap.phase === 'paused') {
      this.drawPauseOverlay(snap, width, height, minDim, scoreStr);
    } else if (snap.phase === 'gameover') {
      this.drawGameOverOverlay(snap, width, height, minDim);
    }
  }

  private drawHexPill(
    cx: number,
    cy: number,
    pillW: number,
    pillH: number,
    active: boolean,
    width: number
  ): void {
    const ctx = this.ctx;
    const bevel = Math.min(16, pillH * 0.45);
    const x0 = cx - pillW * 0.5;
    const x1 = cx + pillW * 0.5;
    const y0 = cy - pillH * 0.5;
    const y1 = cy + pillH * 0.5;

    ctx.save();
    // Twin horizontal neon-blue edge lines spanning across the screen (frame_01 / frame_02)
    const lineGap = 3.5;
    ctx.strokeStyle = active ? '#3860FF' : '#0E1C68';
    ctx.lineWidth = active ? 2 : 1.5;
    ctx.beginPath();
    ctx.moveTo(0, cy - lineGap);
    ctx.lineTo(x0, cy - lineGap);
    ctx.moveTo(0, cy + lineGap);
    ctx.lineTo(x0, cy + lineGap);
    ctx.moveTo(x1, cy - lineGap);
    ctx.lineTo(width, cy - lineGap);
    ctx.moveTo(x1, cy + lineGap);
    ctx.lineTo(width, cy + lineGap);
    ctx.stroke();

    // Hex-beveled navy menu pill
    ctx.beginPath();
    ctx.moveTo(x0 + bevel, y0);
    ctx.lineTo(x1 - bevel, y0);
    ctx.lineTo(x1, cy);
    ctx.lineTo(x1 - bevel, y1);
    ctx.lineTo(x0 + bevel, y1);
    ctx.lineTo(x0, cy);
    ctx.closePath();

    ctx.fillStyle = active ? '#101C78' : '#080C4A';
    ctx.fill();
    ctx.strokeStyle = active ? '#90C8FF' : '#243C98';
    ctx.lineWidth = active ? 2.2 : 1.2;
    ctx.stroke();
    ctx.restore();
  }

  private drawNGageTitleMenu(
    snap: HudSnapshot,
    width: number,
    height: number,
    minDim: number
  ): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.88)';
    ctx.fillRect(0, 0, width, height);

    // Subtle low-contrast tiled SNAKES watermark pattern matching frame_01 / frame_02
    const wmSize = Math.max(24, Math.round(minDim * 0.08));
    const stepX = wmSize * 5.2;
    const stepY = wmSize * 2.6;
    for (let row = 0; row * stepY < height + stepY; row++) {
      const offsetX = (row % 2) * (stepX * 0.45);
      for (let col = -1; col * stepX < width + stepX; col++) {
        const wx = col * stepX + offsetX;
        const wy = row * stepY + 12;
        this.drawHollowText('SNAKES', wx, wy, wmSize, 'rgba(130, 18, 18, 0.16)', 1.2, 'left', 0.16);
      }
    }

    const titleH = Math.max(26, Math.min(46, Math.round(minDim * 0.08)));
    this.drawHollowText('3D SNAKES', width * 0.5, height * 0.09, titleH, '#FFFFFF', 2.0, 'center', 0.22);

    const pillW = Math.min(width * 0.78, 360);
    const pillH = Math.max(34, Math.min(46, Math.round(height * 0.068)));
    const labelH = Math.max(12, Math.round(pillH * 0.38));

    if (snap.menuSubscreen === 'main') {
      const items: Array<{ label: string; action: TitleHitAction }> = [
        { label: 'START GAME', action: 'start' },
        {
          label: `ROOM ${snap.selectedStartRoom + 1}: ${snap.selectedStartRoomName}`,
          action: 'room_select'
        },
        {
          label: snap.classicMode ? 'MODE: CLASSIC 42' : 'MODE: BRIDGE',
          action: 'mode_toggle'
        },
        { label: 'HIGH SCORES', action: 'high_scores' },
        { label: 'HOW TO PLAY', action: 'instructions' }
      ];

      const startY = height * 0.27;
      const rowStep = pillH + Math.max(10, Math.round(height * 0.018));

      for (let i = 0; i < items.length; i++) {
        const cy = startY + i * rowStep;
        const isFocused = snap.menuSelection === i;
        this.drawHexPill(width * 0.5, cy, pillW, pillH, isFocused, width);

        const textColor = isFocused ? '#FFFFFF' : '#7084C8';
        const maxLabelW = i === 1 ? pillW - 92 : pillW - 36;
        const estW = items[i].label.length * labelH * (5 / 7) * 1.14;
        const fitLabelH = estW > maxLabelW ? Math.max(9, Math.floor(labelH * (maxLabelW / estW))) : labelH;
        this.drawHollowText(
          items[i].label,
          width * 0.5,
          cy - fitLabelH * 0.5,
          fitLabelH,
          textColor,
          isFocused ? 1.45 : 1.1,
          'center',
          0.14
        );

        const x0 = width * 0.5 - pillW * 0.5;
        const y0 = cy - pillH * 0.5;

        if (i === 1) {
          // Green < > selector triangles on SELECT ROOM pill (frame_02)
          const arrowW = Math.max(32, pillW * 0.16);
          const triSize = Math.max(6, pillH * 0.22);
          const leftArrowX = x0 + 18;
          const rightArrowX = x0 + pillW - 18;

          ctx.fillStyle = '#20E840';
          ctx.beginPath();
          ctx.moveTo(leftArrowX, cy);
          ctx.lineTo(leftArrowX + triSize, cy - triSize);
          ctx.lineTo(leftArrowX + triSize, cy + triSize);
          ctx.closePath();
          ctx.fill();

          ctx.beginPath();
          ctx.moveTo(rightArrowX, cy);
          ctx.lineTo(rightArrowX - triSize, cy - triSize);
          ctx.lineTo(rightArrowX - triSize, cy + triSize);
          ctx.closePath();
          ctx.fill();

          this.titleHitboxes.push({ x: x0, y: y0, w: arrowW, h: pillH, action: 'room_prev' });
          this.titleHitboxes.push({
            x: x0 + pillW - arrowW,
            y: y0,
            w: arrowW,
            h: pillH,
            action: 'room_next'
          });
          this.titleHitboxes.push({
            x: x0 + arrowW,
            y: y0,
            w: pillW - arrowW * 2,
            h: pillH,
            action: 'room_select'
          });
        } else {
          this.titleHitboxes.push({
            x: x0,
            y: y0,
            w: pillW,
            h: pillH,
            action: items[i].action
          });
        }
      }

      const hintH = Math.max(10, Math.round(minDim * 0.025));
      this.drawHollowText(
        'ENTER TO PLAY   ARROWS TO SELECT',
        width * 0.5,
        height * 0.84,
        hintH,
        '#90A8E8',
        1.0,
        'center',
        0.12
      );
    } else if (snap.menuSubscreen === 'high_scores') {
      const subH = Math.max(16, Math.round(minDim * 0.036));
      this.drawHollowText('HIGH SCORES', width * 0.5, height * 0.24, subH, '#88C0FF', 1.5, 'center', 0.16);

      const scoreStr = String(Math.min(999999, Math.max(0, Math.floor(snap.highScore)))).padStart(6, '0');
      this.drawHollowText('BEST SCORE', width * 0.5, height * 0.35, subH * 0.85, '#B8C8FF', 1.2, 'center', 0.15);
      this.drawHollowText(scoreStr, width * 0.5, height * 0.41, subH * 1.35, '#FFFFFF', 1.8, 'center', 0.22);

      this.drawHollowText(
        `BEST ROOM ${snap.bestRoomReached}`,
        width * 0.5,
        height * 0.54,
        subH * 0.88,
        '#B8C8FF',
        1.2,
        'center',
        0.15
      );
      this.drawSnakeLettersRow(width * 0.5, height * 0.63, minDim, snap.lettersCollected);

      const backY = height * 0.78;
      this.drawHexPill(width * 0.5, backY, pillW * 0.7, pillH, true, width);
      this.drawHollowText('BACK', width * 0.5, backY - labelH * 0.5, labelH, '#FFFFFF', 1.4, 'center', 0.16);
      this.titleHitboxes.push({
        x: width * 0.5 - pillW * 0.35,
        y: backY - pillH * 0.5,
        w: pillW * 0.7,
        h: pillH,
        action: 'back'
      });
    } else {
      const subH = Math.max(15, Math.round(minDim * 0.032));
      this.drawHollowText('HOW TO PLAY', width * 0.5, height * 0.22, subH * 1.1, '#88C0FF', 1.5, 'center', 0.16);

      const lines = [
        'LEFT/RIGHT TURN  SHIFT HARD TURN',
        'UP/SPACE BOOST   DOWN BRAKE',
        'F/7 UTILITY   C/3 CAM   Q/R PEEK',
        'G GRID (HEX/SQ)  M CLASSIC 42',
        'COLLECT SNAKES / NGAGE LETTERS'
      ];
      let y = height * 0.33;
      const lineStep = Math.max(24, Math.round(height * 0.062));
      for (const line of lines) {
        this.drawHollowText(line, width * 0.5, y, Math.max(10, Math.round(subH * 0.78)), '#FFFFFF', 1.1, 'center', 0.1);
        y += lineStep;
      }

      const backY = height * 0.78;
      this.drawHexPill(width * 0.5, backY, pillW * 0.7, pillH, true, width);
      this.drawHollowText('BACK', width * 0.5, backY - labelH * 0.5, labelH, '#FFFFFF', 1.4, 'center', 0.16);
      this.titleHitboxes.push({
        x: width * 0.5 - pillW * 0.35,
        y: backY - pillH * 0.5,
        w: pillW * 0.7,
        h: pillH,
        action: 'back'
      });
    }

    ctx.restore();
  }

  private drawPauseButton(x: number, y: number, size: number, paused: boolean): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = paused ? 'rgba(32, 64, 180, 0.85)' : 'rgba(8, 16, 52, 0.78)';
    ctx.fillRect(x, y, size, size);
    ctx.strokeStyle = paused ? '#FFFFFF' : '#7090D8';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, y, size, size);

    ctx.fillStyle = '#FFFFFF';
    if (paused) {
      // Play triangle
      ctx.beginPath();
      ctx.moveTo(x + size * 0.34, y + size * 0.24);
      ctx.lineTo(x + size * 0.76, y + size * 0.5);
      ctx.lineTo(x + size * 0.34, y + size * 0.76);
      ctx.closePath();
      ctx.fill();
    } else {
      // Twin pause bars
      const barW = Math.max(2, Math.round(size * 0.15));
      const barH = Math.round(size * 0.5);
      const barY = y + (size - barH) * 0.5;
      ctx.fillRect(x + size * 0.28, barY, barW, barH);
      ctx.fillRect(x + size * 0.57, barY, barW, barH);
    }
    ctx.restore();
  }

  private drawMuteIcon(x: number, y: number, size: number, muted: boolean): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.strokeStyle = muted ? '#FF7070' : '#7090D8';
    ctx.lineWidth = 1.6;
    ctx.fillStyle = muted ? 'rgba(20, 8, 8, 0.78)' : 'rgba(8, 16, 52, 0.78)';
    ctx.fillRect(x, y, size, size);
    ctx.strokeRect(x, y, size, size);

    // Speaker cone
    ctx.strokeStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(x + size * 0.22, y + size * 0.4);
    ctx.lineTo(x + size * 0.36, y + size * 0.4);
    ctx.lineTo(x + size * 0.54, y + size * 0.24);
    ctx.lineTo(x + size * 0.54, y + size * 0.76);
    ctx.lineTo(x + size * 0.36, y + size * 0.6);
    ctx.lineTo(x + size * 0.22, y + size * 0.6);
    ctx.closePath();
    ctx.stroke();

    if (muted) {
      ctx.strokeStyle = '#FF5050';
      ctx.beginPath();
      ctx.moveTo(x + size * 0.64, y + size * 0.34);
      ctx.lineTo(x + size * 0.84, y + size * 0.66);
      ctx.moveTo(x + size * 0.84, y + size * 0.34);
      ctx.lineTo(x + size * 0.64, y + size * 0.66);
      ctx.stroke();
    } else {
      ctx.strokeStyle = '#58FF88';
      ctx.beginPath();
      ctx.arc(x + size * 0.56, y + size * 0.5, size * 0.16, -Math.PI * 0.35, Math.PI * 0.35);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x + size * 0.56, y + size * 0.5, size * 0.28, -Math.PI * 0.35, Math.PI * 0.35);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawGpsMinimap(x: number, y: number, size: number, gps: GpsSnapshot): void {
    const ctx = this.ctx;
    const pad = 6;
    const inner = size - pad * 2;
    const spanX = Math.max(1, gps.maxX - gps.minX);
    const spanZ = Math.max(1, gps.maxZ - gps.minZ);
    const scale = inner / Math.max(spanX, spanZ);
    const offsetX = x + pad + (inner - spanX * scale) * 0.5;
    const offsetZ = y + pad + (inner - spanZ * scale) * 0.5;
    const toPx = (wx: number, wz: number): [number, number] => [
      offsetX + (wx - gps.minX) * scale,
      offsetZ + (wz - gps.minZ) * scale
    ];

    ctx.save();
    ctx.fillStyle = gps.surfaceSide === 1 ? 'rgba(6, 12, 32, 0.78)' : 'rgba(24, 8, 28, 0.80)';
    ctx.fillRect(x, y, size, size);
    ctx.strokeStyle = gps.surfaceSide === 1 ? '#5890E8' : '#E068C8';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, y, size, size);

    // Draw room silhouette dots
    const dotR = Math.max(1.5, scale * 0.34);
    for (const t of gps.tiles) {
      const [px, py] = toPx(t.x, t.z);
      ctx.fillStyle =
        t.kind === 'bridge'
          ? '#60B8FF'
          : t.kind === 'obstacle'
          ? '#9820B8'
          : t.kind === 'breakable'
          ? '#FF6820'
          : t.kind === 'crystal'
          ? '#40A8FF'
          : gps.surfaceSide === 1
          ? 'rgba(180, 120, 60, 0.55)'
          : 'rgba(150, 120, 185, 0.55)';
      ctx.fillRect(px - dotR, py - dotR, dotR * 2, dotR * 2);
    }

    // Draw uncollected S-N-A-K-E-S letter marker
    if (gps.letterX !== null && gps.letterZ !== null) {
      const [lx, ly] = toPx(gps.letterX, gps.letterZ);
      ctx.beginPath();
      ctx.arc(lx, ly, Math.max(2.6, dotR * 1.4), 0, Math.PI * 2);
      ctx.fillStyle = '#48FF68';
      ctx.fill();
    }

    // Draw snake body trail inside the GPS map so actual snake size/curve is visible
    const [hx, hy] = toPx(gps.headX, gps.headZ);
    if (gps.bodyPts.length > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 70, 50, 0.9)';
      ctx.lineWidth = Math.max(2.2, dotR * 1.45);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(hx, hy);
      for (const pt of gps.bodyPts) {
        const [bx, by] = toPx(pt.x, pt.z);
        ctx.lineTo(bx, by);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Draw snake live position + heading pointer
    const arrowLen = Math.max(4.5, dotR * 2.5);
    const dx = Math.sin(gps.headYaw);
    const dz = -Math.cos(gps.headYaw);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(hx + dx * arrowLen, hy + dz * arrowLen);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(hx, hy, Math.max(2.8, dotR * 1.55), 0, Math.PI * 2);
    ctx.fillStyle = '#FF2828';
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.0;
    ctx.stroke();

    // Compact label bar underneath: bold snake length + active side
    const sideLabel = gps.surfaceSide === 1 ? 'TOP' : 'FLIP';
    this.drawHollowText(
      `LEN ${gps.snakeLength} ${sideLabel}`,
      x,
      y + size + 4,
      11,
      gps.surfaceSide === 1 ? '#D8ECFF' : '#FFB0F0',
      1.2,
      'left',
      0.1
    );
    ctx.restore();
  }

  private drawRadarDial(
    cx: number,
    cy: number,
    r: number,
    angle: number,
    objectiveBearing: number
  ): void {
    const ctx = this.ctx;
    ctx.save();

    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#080808';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#9E9E9E';
    ctx.stroke();

    const innerR = r * 0.78;
    const sweepStart = angle;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, innerR, sweepStart, sweepStart + Math.PI * 1.15);
    ctx.closePath();
    ctx.fillStyle = '#A89898';
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, innerR, sweepStart + Math.PI * 1.15, sweepStart + Math.PI * 1.55);
    ctx.closePath();
    ctx.fillStyle = '#6A5858';
    ctx.fill();

    // Directional objective blip (bearing 0 = straight up / -PI/2 in canvas coords)
    const canvasAngle = objectiveBearing - Math.PI * 0.5;
    const blipR = r * 0.68;
    const bx = cx + Math.cos(canvasAngle) * blipR;
    const by = cy + Math.sin(canvasAngle) * blipR;
    ctx.beginPath();
    ctx.arc(bx, by, Math.max(2.5, r * 0.14), 0, Math.PI * 2);
    ctx.fillStyle = '#48FF68';
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.2, 0, Math.PI * 2);
    ctx.fillStyle = '#181818';
    ctx.fill();

    ctx.restore();
  }

  private drawPowerUpSlot(
    x: number,
    y: number,
    size: number,
    kind: PowerUpKind,
    remaining: number,
    duration: number
  ): void {
    const ctx = this.ctx;
    const frac = Math.max(0, Math.min(1, remaining / Math.max(0.01, duration)));
    const accent =
      kind === 'magnet' ? '#40E8FF' : kind === 'shield' ? '#48FF88' : '#FFB820';

    ctx.save();
    ctx.fillStyle = 'rgba(12, 16, 28, 0.86)';
    ctx.fillRect(x, y, size, size);
    ctx.strokeStyle = '#A8C898';
    ctx.lineWidth = 1.8;
    ctx.strokeRect(x, y, size, size);

    const cx = x + size * 0.5;
    const cy = y + size * 0.48;
    const r = size * 0.26;

    // Power-up vector emblem
    ctx.strokeStyle = accent;
    ctx.fillStyle = accent;
    ctx.lineWidth = 2.2;
    if (kind === 'magnet') {
      ctx.beginPath();
      ctx.arc(cx, cy, r, Math.PI, 0, false);
      ctx.stroke();
      ctx.fillRect(cx - r - 1.5, cy, 3, r * 0.8);
      ctx.fillRect(cx + r - 1.5, cy, 3, r * 0.8);
    } else if (kind === 'shield') {
      ctx.beginPath();
      ctx.moveTo(cx, cy - r);
      ctx.lineTo(cx + r, cy - r * 0.35);
      ctx.lineTo(cx + r * 0.65, cy + r * 0.65);
      ctx.lineTo(cx, cy + r);
      ctx.lineTo(cx - r * 0.65, cy + r * 0.65);
      ctx.lineTo(cx - r, cy - r * 0.35);
      ctx.closePath();
      ctx.stroke();
    } else {
      // 3-orb overdrive cluster matching frame_11
      const offsets = [
        [0, -r * 0.55],
        [-r * 0.55, r * 0.45],
        [r * 0.55, r * 0.45]
      ];
      for (const [ox, oy] of offsets) {
        ctx.beginPath();
        ctx.arc(cx + ox, cy + oy, r * 0.36, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Countdown bar at bottom of icon box
    const barW = size - 6;
    ctx.fillStyle = '#182030';
    ctx.fillRect(x + 3, y + size - 6, barW, 3);
    ctx.fillStyle = accent;
    ctx.fillRect(x + 3, y + size - 6, barW * frac, 3);
    ctx.restore();
  }

  private drawBoostMeter(x: number, y: number, w: number, h: number, energy: number): void {
    const ctx = this.ctx;
    const skew = h * 0.35;
    const depth = 5;
    const lowEnergy = energy < 0.25;

    ctx.save();
    // 3D gold or warm orange-red bottom/right bevel shadow when energy < 0.25 (frame_11)
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.lineTo(x + w - skew, y + h);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w, y + depth);
    ctx.lineTo(x + w - skew, y + h + depth);
    ctx.lineTo(x, y + h + depth);
    ctx.closePath();
    ctx.fillStyle = lowEnergy ? '#B83000' : '#8A5400';
    ctx.fill();

    // Dark interior track
    ctx.beginPath();
    ctx.moveTo(x + skew, y);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w - skew, y + h);
    ctx.lineTo(x, y + h);
    ctx.closePath();
    ctx.fillStyle = lowEnergy ? '#2A0800' : '#000820';
    ctx.fill();

    // 4 slanted boost segments
    const segments = 4;
    const filledFloat = Math.max(0, Math.min(1, energy)) * segments;
    const segW = (w - skew) / segments;
    for (let i = 0; i < segments; i++) {
      const segFill = Math.max(0, Math.min(1, filledFloat - i));
      const sx0 = x + i * segW + 2;
      const sx1 = sx0 + (segW - 4) * segFill;
      if (segFill > 0.02) {
        ctx.beginPath();
        ctx.moveTo(sx0 + skew * 0.85, y + 2);
        ctx.lineTo(sx1 + skew * 0.85, y + 2);
        ctx.lineTo(sx1, y + h - 2);
        ctx.lineTo(sx0, y + h - 2);
        ctx.closePath();
        ctx.fillStyle = lowEnergy ? '#FF4810' : '#0038FF';
        ctx.fill();
      }
      if (i > 0) {
        ctx.beginPath();
        ctx.moveTo(x + i * segW + skew * 0.85, y + 1);
        ctx.lineTo(x + i * segW, y + h - 1);
        ctx.strokeStyle = lowEnergy ? '#501808' : '#182860';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    ctx.beginPath();
    ctx.moveTo(x + skew, y);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w - skew, y + h);
    ctx.lineTo(x, y + h);
    ctx.closePath();
    ctx.strokeStyle = lowEnergy ? '#FF6820' : '#C88810';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.restore();
  }

  private drawSnakesCascade(
    width: number,
    height: number,
    activeIndex: number,
    timer: number
  ): void {
    const letters = ['S', 'N', 'A', 'K', 'E', 'S'];
    const baseSize = Math.max(36, Math.min(72, Math.round(Math.min(width, height) * 0.12)));
    const spacing = baseSize * 0.92;
    const startX = width * 0.5 - ((letters.length - 1) * spacing) * 0.5;
    const centerY = height * 0.42;
    const alpha = Math.min(1, timer * 0.8);

    for (let i = 0; i < letters.length; i++) {
      const isHighlight = i === activeIndex;
      const h = isHighlight ? baseSize * 1.32 : baseSize;
      const x = startX + i * spacing;
      const y = centerY - h * 0.5;
      const stroke = isHighlight
        ? `rgba(255, 255, 255, ${alpha.toFixed(2)})`
        : `rgba(180, 180, 180, ${(alpha * 0.72).toFixed(2)})`;
      this.drawHollowText(letters[i], x, y, h, stroke, isHighlight ? 2.4 : 1.5, 'center', 0);
    }
  }

  private drawSnakeLettersRow(
    cx: number,
    y: number,
    minDim: number,
    collected: boolean[]
  ): void {
    const letters = ['S', 'N', 'A', 'K', 'E', 'S'];
    const letterH = Math.max(16, Math.round(minDim * 0.036));
    const step = letterH * 1.25;
    const startX = cx - ((letters.length - 1) * step) * 0.5;
    for (let i = 0; i < letters.length; i++) {
      const hit = Boolean(collected[i]);
      this.drawHollowText(
        letters[i],
        startX + i * step,
        y,
        letterH,
        hit ? '#58FF68' : '#404858',
        hit ? 1.7 : 1.1,
        'center',
        0
      );
    }
  }

  private drawSnakeProgressBar(
    cx: number,
    cy: number,
    barW: number,
    progress: number
  ): void {
    const ctx = this.ctx;
    const halfW = barW * 0.5;
    const bodyH = 7;
    const headLen = 18;
    const headHalfH = 12;
    const tailTipX = cx - halfW;
    const neckX = cx + halfW - headLen;
    const headTipX = cx + halfW;

    const traceSnakePath = () => {
      ctx.beginPath();
      ctx.moveTo(tailTipX, cy);
      ctx.lineTo(tailTipX + 22, cy - bodyH);
      ctx.lineTo(neckX - headLen * 0.6, cy - bodyH);
      ctx.lineTo(neckX, cy - headHalfH);
      ctx.lineTo(headTipX, cy);
      ctx.lineTo(neckX, cy + headHalfH);
      ctx.lineTo(neckX - headLen * 0.6, cy + bodyH);
      ctx.lineTo(tailTipX + 22, cy + bodyH);
      ctx.closePath();
    };

    ctx.save();
    traceSnakePath();
    ctx.fillStyle = '#0A0A10';
    ctx.fill();

    // Clip to snake silhouette and fill progress from left (tail) to right (head)
    const fillX = tailTipX + barW * Math.max(0.06, Math.min(1, progress));
    ctx.save();
    traceSnakePath();
    ctx.clip();
    ctx.fillStyle = '#F01010';
    ctx.fillRect(tailTipX, cy - headHalfH - 2, fillX - tailTipX, headHalfH * 2 + 4);
    ctx.restore();

    traceSnakePath();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  }

  private drawGameOverOverlay(
    snap: HudSnapshot,
    width: number,
    height: number,
    minDim: number
  ): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.90)';
    ctx.fillRect(0, 0, width, height);

    const titleH = Math.max(24, Math.min(44, Math.round(minDim * 0.078)));
    const labelH = Math.max(13, Math.round(titleH * 0.44));
    const digitH = Math.max(22, Math.min(42, Math.round(minDim * 0.075)));

    const reasonText =
      snap.crashReason === 'wall'
        ? 'WALL IMPACT'
        : snap.crashReason === 'self'
        ? 'SELF COLLISION'
        : snap.crashReason === 'timeout'
        ? 'TIME UP'
        : 'VOID FALL';

    this.drawHollowText('GAME OVER', width * 0.5, height * 0.14, titleH, '#FFFFFF', 1.9, 'center', 0.2);
    this.drawHollowText(
      `ROOM ${snap.roomNumber} - ${reasonText}`,
      width * 0.5,
      height * 0.14 + titleH + 10,
      labelH,
      '#B8C8FF',
      1.2,
      'center',
      0.14
    );

    // Level Progress Snake Silhouette Bar (frame_08)
    const snakeBarY = height * 0.36;
    this.drawHollowText('LEVEL', width * 0.5, snakeBarY - labelH - 12, labelH, '#C0C8D8', 1.2, 'center', 0.16);
    this.drawSnakeProgressBar(width * 0.5, snakeBarY, Math.min(width * 0.72, 280), snap.evolutionProgress);

    // Final Score & Best Score
    const scoreStr = String(Math.min(999999, Math.max(0, Math.floor(snap.score)))).padStart(6, '0');
    const bestStr = String(Math.min(999999, Math.max(0, Math.floor(snap.highScore)))).padStart(6, '0');

    this.drawHollowText('FINAL SCORE', width * 0.5, height * 0.47, labelH, '#C0C8D8', 1.2, 'center', 0.16);
    this.drawHollowText(scoreStr, width * 0.5, height * 0.52, digitH, '#FFFFFF', 1.8, 'center', 0.22);

    this.drawHollowText(`BEST ${bestStr}`, width * 0.5, height * 0.63, labelH * 1.15, '#B8C8FF', 1.3, 'center', 0.18);

    // Dynamic near-miss / new-best / open-loop callout + Medal tier
    const medal =
      snap.score >= 2500 ? 'GOLD' : snap.score >= 1000 ? 'SILVER' : snap.score >= 300 ? 'BRONZE' : '';
    const gapToBest = Math.max(0, snap.highScore - snap.score);
    const pctLeft = Math.round((1 - Math.min(1, snap.evolutionProgress)) * 100);
    const callout =
      snap.score > 0 && snap.score >= snap.highScore
        ? `NEW BEST!${medal ? `  ${medal}` : ''}`
        : gapToBest > 0 && gapToBest <= 600
        ? `${gapToBest} PTS FROM BEST!`
        : snap.exitUnlocked
        ? 'EXIT WAS OPEN!'
        : pctLeft <= 45
        ? `${pctLeft}% FROM EXIT!`
        : medal
        ? `MEDAL: ${medal}`
        : `MAX MULTIPLIER X${snap.multiplier}`;
    this.drawHollowText(
      callout,
      width * 0.5,
      height * 0.685,
      Math.max(11, Math.round(labelH * 0.9)),
      '#FFE066',
      1.2,
      'center',
      0.14
    );

    // S N A K E S collected status
    this.drawSnakeLettersRow(width * 0.5, height * 0.735, minDim, snap.lettersCollected);

    // Side-by-side Retry & Menu / Rooms CTAs
    const ctaH = Math.max(12, Math.round(titleH * 0.38));
    const btnGap = 14;
    const totalW = Math.min(width * 0.9, 390);
    const retryW = Math.round(totalW * 0.56);
    const menuW = totalW - retryW - btnGap;
    const boxH = ctaH + 20;
    const startX = (width - totalW) * 0.5;
    const boxY = height * 0.825;

    ctx.fillStyle = 'rgba(10, 24, 72, 0.92)';
    ctx.fillRect(startX, boxY, retryW, boxH);
    ctx.strokeStyle = '#D49414';
    ctx.lineWidth = 2;
    ctx.strokeRect(startX, boxY, retryW, boxH);
    this.drawHollowText('RETRY (ENTER)', startX + retryW * 0.5, boxY + 10, ctaH, '#FFFFFF', 1.35, 'center', 0.12);
    this.gameOverHitboxes.push({ x: startX, y: boxY, w: retryW, h: boxH, action: 'retry' });

    const menuX = startX + retryW + btnGap;
    ctx.fillStyle = 'rgba(18, 22, 48, 0.92)';
    ctx.fillRect(menuX, boxY, menuW, boxH);
    ctx.strokeStyle = '#7090D8';
    ctx.lineWidth = 1.8;
    ctx.strokeRect(menuX, boxY, menuW, boxH);
    this.drawHollowText('MENU / ROOMS', menuX + menuW * 0.5, boxY + 10, ctaH, '#B8C8FF', 1.25, 'center', 0.1);
    this.gameOverHitboxes.push({ x: menuX, y: boxY, w: menuW, h: boxH, action: 'menu' });

    ctx.restore();
  }

  private drawPauseOverlay(
    snap: HudSnapshot,
    width: number,
    height: number,
    minDim: number,
    scoreStr: string
  ): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.84)';
    ctx.fillRect(0, 0, width, height);

    const titleH = Math.max(26, Math.min(48, Math.round(minDim * 0.08)));
    const labelH = Math.max(13, Math.round(titleH * 0.42));
    this.drawHollowText('PAUSED', width * 0.5, height * 0.22, titleH, '#FFFFFF', 1.9, 'center', 0.22);
    this.drawHollowText(
      `ROOM ${snap.roomNumber} - ${snap.roomName}`,
      width * 0.5,
      height * 0.22 + titleH + 10,
      Math.max(11, Math.round(labelH * 0.88)),
      '#B8C8FF',
      1.2,
      'center',
      0.12
    );
    this.drawHollowText(
      `SCORE ${scoreStr}`,
      width * 0.5,
      height * 0.22 + titleH + labelH + 22,
      labelH,
      '#FFFFFF',
      1.3,
      'center',
      0.16
    );

    const btnW = Math.min(width * 0.72, 260);
    const btnH = Math.max(36, Math.round(minDim * 0.068));
    const ctaH = Math.max(12, Math.round(btnH * 0.36));
    const startY = height * 0.49;
    const gap = btnH + 14;
    const x0 = (width - btnW) * 0.5;

    const actions: Array<{ label: string; action: PauseMenuHitAction; border: string; bg: string }> = [
      { label: 'RESUME', action: 'resume', border: '#D49414', bg: 'rgba(10, 28, 84, 0.94)' },
      { label: 'RETRY', action: 'retry', border: '#7090D8', bg: 'rgba(16, 22, 54, 0.94)' },
      { label: 'MENU / ROOMS', action: 'menu', border: '#5868A8', bg: 'rgba(14, 16, 36, 0.94)' }
    ];

    for (let i = 0; i < actions.length; i++) {
      const a = actions[i];
      const y0 = startY + i * gap;
      ctx.fillStyle = a.bg;
      ctx.fillRect(x0, y0, btnW, btnH);
      ctx.strokeStyle = a.border;
      ctx.lineWidth = i === 0 ? 2.2 : 1.6;
      ctx.strokeRect(x0, y0, btnW, btnH);
      this.drawHollowText(a.label, width * 0.5, y0 + (btnH - ctaH) * 0.5, ctaH, '#FFFFFF', 1.35, 'center', 0.14);
      this.pauseMenuHitboxes.push({ x: x0, y: y0, w: btnW, h: btnH, action: a.action });
    }
    ctx.restore();
  }
}
