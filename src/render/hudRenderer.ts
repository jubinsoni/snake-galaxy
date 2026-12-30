import type { HudSnapshot } from '../types';

/**
 * Custom hollow-outlined retro geometric stroke glyph definitions (5x7 coordinate space).
 * Each glyph is an array of closed or open polylines in [0..5] x [0..7] so we render authentic
 * hollow pixel-vector HUD typography matching the N-Gage Snakes reference screenshots
 * without any external font dependencies.
 */
type Polyline = ReadonlyArray<readonly [number, number]>;
interface HollowGlyph {
  loops: Polyline[];
  open?: Polyline[];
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
  '/': {
    loops: [
      [
        [3.4, 0],
        [4.8, 0],
        [1.6, 7],
        [0.2, 7]
      ]
    ]
  }
};

export class HudRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;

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
        // Fallback crisp hollow geometric stroke via monospace system font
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

    const minDim = Math.min(width, height);
    const padX = Math.max(12, Math.round(width * 0.032));
    const topY = Math.max(14, Math.round(height * 0.032));

    // Scale typography responsively for 9:16 portrait and 16:9 landscape
    const scoreH = Math.max(22, Math.min(40, Math.round(minDim * 0.068)));
    const smallH = Math.max(14, Math.round(scoreH * 0.62));
    const multH = Math.max(16, Math.round(scoreH * 0.68));
    const lineW = Math.max(1.3, scoreH * 0.055);

    // 1. Top-Left: Combo counter + Path Value below it
    this.drawHollowText(String(snap.comboCounter), padX, topY + 2, smallH, '#FFFFFF', lineW * 0.9, 'left', 0.18);
    this.drawHollowText(String(snap.pathValue), padX, topY + smallH + 10, smallH, '#FFFFFF', lineW * 0.9, 'left', 0.18);

    // 2. Top-Center: 6-digit zero-padded Score + blue Evolution Bar directly beneath
    const scoreStr = String(Math.min(999999, Math.max(0, Math.floor(snap.score)))).padStart(6, '0');
    this.drawHollowText(scoreStr, width * 0.5, topY, scoreH, '#FFFFFF', lineW, 'center', 0.24);

    const barW = Math.min(width * 0.56, scoreH * 8.2);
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

    // 3. Top-Right: Multiplier (x1..x12)
    this.drawHollowText(
      `x${snap.multiplier}`,
      width - padX,
      topY + 2,
      multH,
      '#FFFFFF',
      lineW * 0.95,
      'right',
      0.16
    );

    // 4. Bottom-Left: Circular Sonar / Radar Dial (matching ref_01..ref_11)
    const dialRadius = Math.max(20, Math.min(34, Math.round(minDim * 0.056)));
    const dialX = padX + dialRadius;
    const dialY = height - padX - dialRadius;
    this.drawRadarDial(dialX, dialY, dialRadius, snap.radarAngle);

    // 5. Bottom-Right: Slanted 3D Gold-trimmed 4-segment Blue Boost Meter
    const meterW = Math.max(88, Math.min(156, Math.round(minDim * 0.25)));
    const meterH = Math.max(14, Math.round(meterW * 0.16));
    const meterX = width - padX - meterW;
    const meterY = height - padX - meterH - 6;
    this.drawBoostMeter(meterX, meterY, meterW, meterH, snap.boostEnergy);

    // 6. Floating Hollow Popups above snake head (center-upper screen)
    for (const p of snap.popups) {
      const alpha = Math.max(0.15, 1 - p.age / p.duration);
      const px = width * 0.5;
      const py = height * 0.44 + p.screenOffsetY;
      const stroke = `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
      const mainH = Math.max(22, Math.round(scoreH * 0.85));
      this.drawHollowText(p.text, px, py, mainH, stroke, lineW * 0.95, 'center', 0.2);
      if (p.subText) {
        this.drawHollowText(p.subText, px, py + mainH + 4, mainH * 0.9, stroke, lineW * 0.9, 'center', 0.2);
      }
      if (p.multText) {
        this.drawHollowText(
          p.multText,
          px,
          py + mainH * 1.9 + 8,
          mainH * 0.85,
          stroke,
          lineW * 0.9,
          'center',
          0.16
        );
      }
    }

    // 7. S N A K E S Letter Pickup Wireframe Cascade (matching ref_11_snakes_bonus.png)
    if (snap.snakesBannerTimer > 0) {
      this.drawSnakesCascade(width, height, snap.activeLetterIndex, snap.snakesBannerTimer);
    }

    // 8. Exit Unlocked Subtle Guidance
    if (snap.phase === 'playing' && snap.exitUnlocked) {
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
    }

    // 9. Overlays: Start, Pause, Game Over
    if (snap.phase === 'title') {
      this.drawOverlay(
        width,
        height,
        '3D SNAKES',
        ['HEX ROOMS', `BEST ${String(snap.highScore).padStart(6, '0')}`],
        'TAP OR PRESS ENTER',
        'ARROWS / SWIPE TO STEER   UP / SPACE TO BOOST'
      );
    } else if (snap.phase === 'paused') {
      this.drawOverlay(
        width,
        height,
        'PAUSED',
        [`ROOM ${snap.roomNumber}`, `SCORE ${String(snap.score).padStart(6, '0')}`],
        'PRESS P OR TAP TO RESUME',
        ''
      );
    } else if (snap.phase === 'gameover') {
      const reasonText =
        snap.crashReason === 'wall'
          ? 'WALL IMPACT'
          : snap.crashReason === 'self'
          ? 'SELF COLLISION'
          : 'VOID FALL';
      this.drawOverlay(
        width,
        height,
        'GAME OVER',
        [
          reasonText,
          `SCORE ${String(snap.score).padStart(6, '0')}`,
          `BEST ${String(snap.highScore).padStart(6, '0')}`
        ],
        'TAP OR ENTER TO RETRY',
        ''
      );
    }
  }

  private drawRadarDial(cx: number, cy: number, r: number, angle: number): void {
    const ctx = this.ctx;
    ctx.save();

    // Outer dark disc
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#080808';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#9E9E9E';
    ctx.stroke();

    // Inner pie sectors matching ref_01..ref_11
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

    // Inner center dot
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.22, 0, Math.PI * 2);
    ctx.fillStyle = '#181818';
    ctx.fill();

    ctx.restore();
  }

  private drawBoostMeter(x: number, y: number, w: number, h: number, energy: number): void {
    const ctx = this.ctx;
    const skew = h * 0.35;
    const depth = 5;

    ctx.save();
    // 3D gold bottom/right bevel shadow
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.lineTo(x + w - skew, y + h);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w, y + depth);
    ctx.lineTo(x + w - skew, y + h + depth);
    ctx.lineTo(x, y + h + depth);
    ctx.closePath();
    ctx.fillStyle = '#8A5400';
    ctx.fill();

    // Dark interior track
    ctx.beginPath();
    ctx.moveTo(x + skew, y);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w - skew, y + h);
    ctx.lineTo(x, y + h);
    ctx.closePath();
    ctx.fillStyle = '#000820';
    ctx.fill();

    // 4 slanted blue boost segments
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
        ctx.fillStyle = '#0038FF';
        ctx.fill();
      }
      // Segment divider ticks
      if (i > 0) {
        ctx.beginPath();
        ctx.moveTo(x + i * segW + skew * 0.85, y + 1);
        ctx.lineTo(x + i * segW, y + h - 1);
        ctx.strokeStyle = '#182860';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    // Gold 3D outer rim
    ctx.beginPath();
    ctx.moveTo(x + skew, y);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w - skew, y + h);
    ctx.lineTo(x, y + h);
    ctx.closePath();
    ctx.strokeStyle = '#C88810';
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

  private drawOverlay(
    width: number,
    height: number,
    title: string,
    lines: string[],
    cta: string,
    hint: string
  ): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.56)';
    ctx.fillRect(0, 0, width, height);

    const minDim = Math.min(width, height);
    const titleH = Math.max(28, Math.min(52, Math.round(minDim * 0.085)));
    const lineH = Math.max(16, Math.round(titleH * 0.48));
    const ctaH = Math.max(16, Math.round(titleH * 0.5));

    const centerY = height * 0.42;
    this.drawHollowText(title, width * 0.5, centerY - titleH * 1.4, titleH, '#FFFFFF', 2.0, 'center', 0.22);

    let y = centerY - titleH * 0.1;
    for (const line of lines) {
      this.drawHollowText(line, width * 0.5, y, lineH, '#B8C8FF', 1.4, 'center', 0.18);
      y += lineH + 10;
    }

    // Crisp retro bordered CTA box
    const boxW = Math.min(width * 0.84, ctaH * cta.length * 0.9 + 36);
    const boxH = ctaH + 22;
    const boxX = (width - boxW) * 0.5;
    const boxY = y + 14;

    ctx.fillStyle = 'rgba(10, 24, 72, 0.82)';
    ctx.fillRect(boxX, boxY, boxW, boxH);
    ctx.strokeStyle = '#D49414';
    ctx.lineWidth = 2;
    ctx.strokeRect(boxX, boxY, boxW, boxH);

    this.drawHollowText(cta, width * 0.5, boxY + 11, ctaH, '#FFFFFF', 1.5, 'center', 0.15);

    if (hint) {
      const hintH = Math.max(10, Math.round(minDim * 0.024));
      this.drawHollowText(hint, width * 0.5, boxY + boxH + 16, hintH, '#A0A8C0', 1.0, 'center', 0.12);
    }

    ctx.restore();
  }
}
