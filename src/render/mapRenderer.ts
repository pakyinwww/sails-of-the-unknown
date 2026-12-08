import {
  DOCK_DISTANCE,
  LANDMASSES,
  REGION_META,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from '../core/data/worldData';
import { sampleWind } from '../core/simulation/engine';
import { distance } from '../core/simulation/geometry';
import type { GameState, Port, Vec2 } from '../core/types';

export interface CameraState {
  x: number; // world center x
  y: number; // world center y
  zoom: number;
}

interface WindParticle {
  x: number;
  y: number;
  life: number;
  maxLife: number;
}

export class VintageChartRenderer {
  private fogCanvas: HTMLCanvasElement;
  private fogCtx: CanvasRenderingContext2D;
  private particles: WindParticle[] = [];

  constructor() {
    this.fogCanvas = document.createElement('canvas');
    this.fogCanvas.width = 120;
    this.fogCanvas.height = 80;
    const ctx = this.fogCanvas.getContext('2d');
    if (!ctx) throw new Error('Unable to create offscreen fog canvas');
    this.fogCtx = ctx;

    for (let i = 0; i < 85; i++) {
      this.particles.push(this.spawnParticle());
    }
  }

  private spawnParticle(): WindParticle {
    return {
      x: Math.random() * WORLD_WIDTH,
      y: Math.random() * WORLD_HEIGHT,
      life: Math.random() * 2.5,
      maxLife: 1.8 + Math.random() * 1.8,
    };
  }

  public screenToWorld(
    screenX: number,
    screenY: number,
    canvasWidth: number,
    canvasHeight: number,
    camera: CameraState
  ): Vec2 {
    return {
      x: (screenX - canvasWidth / 2) / camera.zoom + camera.x,
      y: (screenY - canvasHeight / 2) / camera.zoom + camera.y,
    };
  }

  public findPortAtScreen(
    state: GameState,
    screenX: number,
    screenY: number,
    canvasWidth: number,
    canvasHeight: number,
    camera: CameraState
  ): Port | null {
    const world = this.screenToWorld(
      screenX,
      screenY,
      canvasWidth,
      canvasHeight,
      camera
    );
    for (const port of state.ports) {
      if (!port.discovered) continue;
      if (distance(world, port.pos) <= 28 / Math.max(0.6, camera.zoom)) {
        return port;
      }
    }
    return null;
  }

  public render(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    state: GameState,
    camera: CameraState,
    dtSeconds: number,
    hoveredPortId: string | null
  ): void {
    // 1. Aged parchment sea background
    ctx.save();
    ctx.fillStyle = '#e6d5b2';
    ctx.fillRect(0, 0, width, height);

    // Camera transform
    ctx.translate(width / 2, height / 2);
    ctx.scale(camera.zoom, camera.zoom);
    ctx.translate(-camera.x, -camera.y);

    // Ocean chart base fill
    const oceanGrad = ctx.createRadialGradient(
      WORLD_WIDTH * 0.45,
      WORLD_HEIGHT * 0.45,
      100,
      WORLD_WIDTH * 0.5,
      WORLD_HEIGHT * 0.5,
      WORLD_WIDTH * 0.78
    );
    oceanGrad.addColorStop(0, '#efe1c1');
    oceanGrad.addColorStop(0.65, '#e2cea3');
    oceanGrad.addColorStop(1, '#cfb584');
    ctx.fillStyle = oceanGrad;
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    // 2. Nautical grid & rhumb lines
    this.drawChartGridAndRhumbLines(ctx);

    // 3. Subtle sea zone labels (on revealed parchment)
    this.drawRegionWatermarks(ctx);

    // 4. Wind particles
    this.updateAndDrawWindParticles(ctx, state, dtSeconds);

    // 5. Landmasses with bathymetry halo + sepia ink coastlines
    this.drawLandmasses(ctx);

    // 6. Discovered landmarks
    this.drawLandmarks(ctx, state);

    // 7. Discovered ports
    this.drawPorts(ctx, state, hoveredPortId);

    // 8. Fleet wake trail, waypoint dashed ink line, and flagship icon
    this.drawFleet(ctx, state);

    // 9. Vintage parchment Fog of War overlay
    this.drawFogOfWar(ctx, state);

    // 10. Decorative outer chart border
    ctx.strokeStyle = '#5c4024';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, WORLD_WIDTH - 6, WORLD_HEIGHT - 6);
    ctx.strokeStyle = '#8b6840';
    ctx.lineWidth = 2;
    ctx.strokeRect(12, 12, WORLD_WIDTH - 24, WORLD_HEIGHT - 24);

    ctx.restore();

    // 11. Subtle screen vignette for warm antique frame
    const vig = ctx.createRadialGradient(
      width / 2,
      height / 2,
      Math.min(width, height) * 0.35,
      width / 2,
      height / 2,
      Math.max(width, height) * 0.75
    );
    vig.addColorStop(0, 'rgba(43, 29, 18, 0)');
    vig.addColorStop(1, 'rgba(43, 29, 18, 0.28)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);
  }

  private drawChartGridAndRhumbLines(ctx: CanvasRenderingContext2D): void {
    // Lat/lon grid
    ctx.strokeStyle = 'rgba(115, 86, 52, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= WORLD_WIDTH; x += 160) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, WORLD_HEIGHT);
    }
    for (let y = 0; y <= WORLD_HEIGHT; y += 160) {
      ctx.moveTo(0, y);
      ctx.lineTo(WORLD_WIDTH, y);
    }
    ctx.stroke();

    // Two classic compass-rose rhumb-line centers
    const roses: Vec2[] = [
      { x: 860, y: 610 },
      { x: 1640, y: 860 },
    ];
    for (const center of roses) {
      ctx.strokeStyle = 'rgba(122, 87, 48, 0.12)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(center.x, center.y);
        ctx.lineTo(center.x + Math.cos(a) * 1400, center.y + Math.sin(a) * 1400);
        ctx.stroke();
      }
      this.drawCompassRose(ctx, center.x, center.y, 44);
    }
  }

  private drawCompassRose(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    radius: number
  ): void {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = 'rgba(94, 65, 34, 0.35)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.65, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const len = i % 2 === 0 ? radius : radius * 0.68;
      ctx.save();
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(0, -len);
      ctx.lineTo(6, 0);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fillStyle =
        i === 0 ? 'rgba(143, 52, 34, 0.45)' : 'rgba(94, 65, 34, 0.32)';
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0, -len);
      ctx.lineTo(-6, 0);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.strokeStyle = 'rgba(94, 65, 34, 0.32)';
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  private drawRegionWatermarks(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.font = 'italic 600 28px "Noto Serif TC", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(92, 68, 42, 0.24)';
    ctx.fillText('內海貿易圈', 620, 620);
    ctx.fillText('信風群島海域', 1320, 650);
    ctx.fillText('香料礁海', 1820, 890);

    ctx.font = 'italic 500 15px "Cinzel", Georgia, serif';
    ctx.fillStyle = 'rgba(92, 68, 42, 0.22)';
    ctx.fillText('MARE INTERNUM', 620, 646);
    ctx.fillText('ARCHIPELAGUS VENTI', 1320, 676);
    ctx.fillText('MARE AROMATUM', 1820, 916);
    ctx.restore();
  }

  private updateAndDrawWindParticles(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    dtSeconds: number
  ): void {
    const activeDt = state.speedMultiplier === 0 ? dtSeconds * 0.25 : dtSeconds;
    ctx.save();
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';

    for (const p of this.particles) {
      const wind = sampleWind(p, state.day);
      const speed = 38 * wind.strength;
      p.x += Math.cos(wind.angle) * speed * activeDt;
      p.y += Math.sin(wind.angle) * speed * activeDt;
      p.life += activeDt;

      if (
        p.life >= p.maxLife ||
        p.x < 0 ||
        p.x > WORLD_WIDTH ||
        p.y < 0 ||
        p.y > WORLD_HEIGHT
      ) {
        Object.assign(p, this.spawnParticle());
        p.life = 0;
        continue;
      }

      const alpha =
        Math.sin((p.life / p.maxLife) * Math.PI) * 0.34 * wind.strength;
      ctx.strokeStyle = `rgba(88, 114, 118, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(
        p.x - Math.cos(wind.angle) * 20,
        p.y - Math.sin(wind.angle) * 20
      );
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawLandmasses(ctx: CanvasRenderingContext2D): void {
    for (const land of LANDMASSES) {
      const pts = land.points;
      if (pts.length < 3) continue;

      const tracePoly = () => {
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) {
          ctx.lineTo(pts[i].x, pts[i].y);
        }
        ctx.closePath();
      };

      // Outer shallow-water contour ring
      tracePoly();
      ctx.strokeStyle = 'rgba(116, 146, 144, 0.24)';
      ctx.lineWidth = 22;
      ctx.lineJoin = 'round';
      ctx.stroke();

      tracePoly();
      ctx.strokeStyle = 'rgba(116, 146, 144, 0.34)';
      ctx.lineWidth = 9;
      ctx.stroke();

      // Parchment landmass fill
      tracePoly();
      ctx.fillStyle = '#c8ac78';
      ctx.fill();

      // Inner darker shoreline shade
      ctx.strokeStyle = '#4e3720';
      ctx.lineWidth = 2.6;
      ctx.stroke();

      // Landmass name label at centroid
      let cx = 0;
      let cy = 0;
      for (const p of pts) {
        cx += p.x;
        cy += p.y;
      }
      cx /= pts.length;
      cy /= pts.length;

      ctx.save();
      ctx.font = '600 15px "Noto Serif TC", Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(68, 46, 24, 0.58)';
      ctx.fillText(land.name, cx, cy);
      ctx.restore();
    }
  }

  private drawLandmarks(ctx: CanvasRenderingContext2D, state: GameState): void {
    for (const lm of state.landmarks) {
      if (!lm.discovered) continue;
      ctx.save();
      ctx.translate(lm.pos.x, lm.pos.y);

      // Golden compass-star marker
      ctx.fillStyle = '#b97b1e';
      ctx.strokeStyle = '#3f2812';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const r = i % 2 === 0 ? 11 : 4.5;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.font = '600 12px "Noto Serif TC", Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#6c4212';
      ctx.fillText(`★ ${lm.name}`, 0, 24);
      ctx.restore();
    }
  }

  private drawPorts(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    hoveredPortId: string | null
  ): void {
    for (const port of state.ports) {
      if (!port.discovered) continue;
      const isHovered = port.id === hoveredPortId;
      const isDocked = state.fleet.dockedPortId === port.id;
      const isDockable =
        !state.fleet.dockedPortId &&
        distance(state.fleet.pos, port.pos) <= DOCK_DISTANCE;
      const regionColor = REGION_META[port.region].color;

      ctx.save();
      ctx.translate(port.pos.x, port.pos.y);

      if (isHovered || isDockable || isDocked) {
        ctx.beginPath();
        ctx.arc(0, 0, isDockable ? 20 : 16, 0, Math.PI * 2);
        ctx.strokeStyle = isDockable ? '#b44522' : '#8b5e2b';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 3]);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Port emblem circle
      ctx.beginPath();
      ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
      ctx.fillStyle = '#f6ebd2';
      ctx.fill();
      ctx.strokeStyle = regionColor;
      ctx.lineWidth = 2.6;
      ctx.stroke();

      // Inner dot
      ctx.beginPath();
      ctx.arc(0, 0, 3.6, 0, Math.PI * 2);
      ctx.fillStyle = regionColor;
      ctx.fill();

      // Name banner
      ctx.font = '700 13px "Noto Serif TC", Georgia, serif';
      const textWidth = ctx.measureText(port.name).width;
      const padX = 8;
      ctx.fillStyle = 'rgba(246, 235, 210, 0.9)';
      ctx.strokeStyle = 'rgba(78, 55, 32, 0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(-textWidth / 2 - padX, -32, textWidth + padX * 2, 20, 4);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#2d1e10';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(port.name, 0, -22);

      ctx.restore();
    }
  }

  private drawFleet(ctx: CanvasRenderingContext2D, state: GameState): void {
    const { fleet } = state;

    // Wake trail
    if (fleet.trail.length > 1) {
      ctx.save();
      ctx.strokeStyle = 'rgba(74, 52, 30, 0.35)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 6]);
      ctx.beginPath();
      ctx.moveTo(fleet.trail[0].x, fleet.trail[0].y);
      for (let i = 1; i < fleet.trail.length; i++) {
        ctx.lineTo(fleet.trail[i].x, fleet.trail[i].y);
      }
      ctx.lineTo(fleet.pos.x, fleet.pos.y);
      ctx.stroke();
      ctx.restore();
    }

    // Waypoint route line
    if (fleet.waypoint && !fleet.dockedPortId) {
      ctx.save();
      ctx.strokeStyle = 'rgba(155, 53, 30, 0.65)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(fleet.pos.x, fleet.pos.y);
      ctx.lineTo(fleet.waypoint.x, fleet.waypoint.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // Target X mark
      const wx = fleet.waypoint.x;
      const wy = fleet.waypoint.y;
      ctx.strokeStyle = '#9b351e';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(wx - 6, wy - 6);
      ctx.lineTo(wx + 6, wy + 6);
      ctx.moveTo(wx + 6, wy - 6);
      ctx.lineTo(wx - 6, wy + 6);
      ctx.stroke();
      ctx.restore();
    }

    // Ship silhouette
    ctx.save();
    ctx.translate(fleet.pos.x, fleet.pos.y);
    ctx.rotate(fleet.heading);

    // Shadow
    ctx.fillStyle = 'rgba(43, 29, 18, 0.25)';
    ctx.beginPath();
    ctx.ellipse(-1, 4, 14, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // Wooden hull
    ctx.fillStyle = '#6c3f1d';
    ctx.strokeStyle = '#2b180b';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(15, 0);
    ctx.quadraticCurveTo(6, 7.5, -12, 6);
    ctx.lineTo(-14, 0);
    ctx.lineTo(-12, -6);
    ctx.quadraticCurveTo(6, -7.5, 15, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Billowing cream sail
    ctx.fillStyle = '#fbf4e3';
    ctx.strokeStyle = '#5c4024';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(4, -9);
    ctx.quadraticCurveTo(10, 0, 4, 9);
    ctx.quadraticCurveTo(1, 0, 4, -9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Red pennant at stern
    ctx.fillStyle = '#b43b22';
    ctx.beginPath();
    ctx.moveTo(-12, 0);
    ctx.lineTo(-18, -3);
    ctx.lineTo(-17, 2);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  private drawFogOfWar(ctx: CanvasRenderingContext2D, state: GameState): void {
    const cols = state.fogCols;
    const rows = state.fogRows;
    if (this.fogCanvas.width !== cols || this.fogCanvas.height !== rows) {
      this.fogCanvas.width = cols;
      this.fogCanvas.height = rows;
    }

    const img = this.fogCtx.createImageData(cols, rows);
    const data = img.data;
    for (let i = 0; i < state.fogGrid.length; i++) {
      const idx = i * 4;
      if (state.fogGrid[i] === 1) {
        data[idx + 3] = 0;
      } else {
        // Uncharted aged parchment tone (#bfa476)
        data[idx] = 191;
        data[idx + 1] = 164;
        data[idx + 2] = 118;
        data[idx + 3] = 242;
      }
    }
    this.fogCtx.putImageData(img, 0, 0);

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.fogCanvas, 0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    ctx.restore();
  }
}
