import { WATER_LEVEL, WORLD_HEIGHT } from './constants';
import { EntityManager } from './EntityManager';
import { InputManager } from './InputManager';
import { IslandManager } from './IslandManager';
import { ParticleSystem } from './ParticleSystem';
import { getTerrainHeight, getVolcanoCrater, isInVolcanoCrater } from './physics';
import { PowerManager } from './PowerManager';
import { Cloud, Islander, PalmTree, Shark, TRex } from './types';

const INK = '#1c120c';

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpColor(hexA: string, hexB: string, t: number): string {
  const c = Math.max(0, Math.min(1, t));
  const a = parseInt(hexA.slice(1), 16);
  const b = parseInt(hexB.slice(1), 16);
  const r = Math.round(lerp((a >> 16) & 255, (b >> 16) & 255, c));
  const g = Math.round(lerp((a >> 8) & 255, (b >> 8) & 255, c));
  const bl = Math.round(lerp(a & 255, b & 255, c));
  return `rgb(${r}, ${g}, ${bl})`;
}

function lerpColorAlpha(hexA: string, hexB: string, t: number, alpha: number): string {
  const c = Math.max(0, Math.min(1, t));
  const a = parseInt(hexA.slice(1), 16);
  const b = parseInt(hexB.slice(1), 16);
  const r = Math.round(lerp((a >> 16) & 255, (b >> 16) & 255, c));
  const g = Math.round(lerp((a >> 8) & 255, (b >> 8) & 255, c));
  const bl = Math.round(lerp(a & 255, b & 255, c));
  return `rgba(${r}, ${g}, ${bl}, ${alpha})`;
}

export class Renderer {
  constructor(
    private island: IslandManager,
    private entities: EntityManager,
    private powers: PowerManager,
    private input: InputManager,
    private particles: ParticleSystem
  ) {}

  public render(
    ctx: CanvasRenderingContext2D,
    worldWidth: number,
    shakeX: number,
    shakeY: number
  ): void {
    const centerX = worldWidth / 2;
    const t = this.island.waveTime;

    ctx.save();
    ctx.translate(shakeX, shakeY);

    // 1. Sky & Celestial Bodies
    this.drawSky(ctx, worldWidth, t);
    this.drawSunOrMoon(ctx, t);
    this.drawHorizonIslands(ctx, worldWidth, centerX);

    // 2. Clouds (behind volcano peak / high sky)
    for (const cloud of this.entities.clouds) {
      this.drawCloud(ctx, cloud, t);
    }

    // 3. Volcano Cone (if on volcano island)
    if (this.island.currentIsland === 'volcano') {
      this.drawVolcanoBackdrop(ctx, centerX, t);
    }

    // 4. Back Ocean Layer (behind island shore)
    this.drawBackOcean(ctx, worldWidth, t);

    // 5. Island Terrain + Craters
    this.drawIslandTerrain(ctx, worldWidth, centerX);
    this.drawCraters(ctx);

    // 6. Island Props: Palm Trees, Tiki Statue, Campfire
    for (const palm of this.island.palms) {
      this.drawPalmTree(ctx, palm, centerX);
    }
    this.drawTikiStatue(ctx, centerX, t);
    this.drawCampfire(ctx, centerX, t);

    // 7. Sharks (behind foreground waves)
    for (const shark of this.entities.sharks) {
      this.drawShark(ctx, shark, t);
    }

    // 8. Coconuts, Islanders, T-Rex, Bees, Meteors, Lava Rocks
    for (const coco of this.entities.coconuts) {
      ctx.save();
      ctx.translate(coco.x, coco.y);
      ctx.rotate(coco.angle);
      ctx.fillStyle = '#5c3317';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, coco.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Three little coconut dots
      ctx.fillStyle = '#2d1608';
      ctx.beginPath();
      ctx.arc(-3, -2, 1.5, 0, Math.PI * 2);
      ctx.arc(2, -3, 1.5, 0, Math.PI * 2);
      ctx.arc(0, 2, 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (const guy of this.entities.islanders) {
      this.drawIslander(ctx, guy, centerX, t);
    }

    for (const rex of this.entities.trexes) {
      this.drawTRex(ctx, rex, t);
    }

    for (const swarm of this.entities.bees) {
      this.drawBeeSwarm(ctx, swarm.x, swarm.y, swarm.buzzPhase);
    }

    for (const m of this.entities.meteors) {
      this.drawMeteor(ctx, m.x, m.y, m.radius, m.angle);
    }

    for (const r of this.entities.lavaRocks) {
      ctx.save();
      ctx.translate(r.x, r.y);
      ctx.rotate(r.angle);
      ctx.fillStyle = '#451a03';
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, r.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(-2, -2, r.radius * 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 9. Front Ocean / Frozen Ice Sheet / Electrified Ocean
    this.drawFrontOcean(ctx, worldWidth, t);

    // 10. Divine Power Effects (Tornado, Laser, Lightning, Magnet Aura)
    if (this.powers.tornado.strength > 0.02) {
      this.drawTornado(ctx);
    }
    if (this.powers.laser.active) {
      this.drawLaser(ctx);
    }
    if (this.powers.magnetActive) {
      this.drawMagnetAura(ctx, t);
    }
    this.drawLightningBolts(ctx);

    // 11. Particles & Ghosts
    this.drawParticles(ctx);
    this.drawGhosts(ctx);

    // 12. Ambient Night Vignette & Lightning Screen Flash
    if (this.island.sun.nightFactor > 0.2) {
      ctx.fillStyle = `rgba(8, 16, 42, ${this.island.sun.nightFactor * 0.24})`;
      ctx.fillRect(-30, -30, worldWidth + 60, WORLD_HEIGHT + 60);
    }
    if (this.island.sun.heatwave) {
      ctx.fillStyle = `rgba(255, 110, 30, ${0.12 + Math.sin(t * 7) * 0.04})`;
      ctx.fillRect(-30, -30, worldWidth + 60, WORLD_HEIGHT + 60);
    }
    if (this.powers.screenFlash > 0) {
      ctx.fillStyle = `rgba(240, 250, 255, ${this.powers.screenFlash * 1.8})`;
      ctx.fillRect(-30, -30, worldWidth + 60, WORLD_HEIGHT + 60);
    }

    ctx.restore();
  }

  private drawSky(ctx: CanvasRenderingContext2D, worldWidth: number, t: number): void {
    const nf = this.island.sun.nightFactor;
    const isVolcano = this.island.currentIsland === 'volcano';
    const heat = this.island.sun.heatwave;

    let topDay = isVolcano ? '#36587a' : '#1d8cd8';
    let midDay = isVolcano ? '#9b6b59' : '#65c9f5';
    let botDay = isVolcano ? '#e59f71' : '#c6f1ff';

    if (heat) {
      topDay = '#991b1b';
      midDay = '#ea580c';
      botDay = '#fde047';
    }

    // Sunset transition peak around nf = 0.5
    const sunsetMix = Math.sin(nf * Math.PI);
    let top = lerpColor(topDay, '#0b1430', nf);
    let mid = lerpColor(midDay, '#172954', nf);
    let bot = lerpColor(botDay, '#243c70', nf);

    if (sunsetMix > 0.05 && !heat) {
      top = lerpColor(top, '#4c2666', sunsetMix * 0.7);
      mid = lerpColor(mid, '#db5c4b', sunsetMix * 0.78);
      bot = lerpColor(bot, '#fbbf24', sunsetMix * 0.8);
    }

    const grad = ctx.createLinearGradient(0, 0, 0, WATER_LEVEL);
    grad.addColorStop(0, top);
    grad.addColorStop(0.58, mid);
    grad.addColorStop(1, bot);
    ctx.fillStyle = grad;
    ctx.fillRect(-40, -40, worldWidth + 80, WATER_LEVEL + 60);

    // Twinkling night stars
    if (nf > 0.35) {
      const alpha = Math.min(1, (nf - 0.35) / 0.5);
      for (const s of this.island.stars) {
        const twinkle = 0.5 + 0.5 * Math.sin(t * 2.5 + s.phase);
        ctx.fillStyle = `rgba(255, 252, 230, ${alpha * (0.35 + twinkle * 0.65)})`;
        ctx.beginPath();
        ctx.arc(s.x * worldWidth, s.y * WORLD_HEIGHT, s.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private drawSunOrMoon(ctx: CanvasRenderingContext2D, t: number): void {
    const sun = this.island.sun;
    const isMoon = sun.nightFactor > 0.55;

    ctx.save();
    ctx.translate(sun.x, sun.y);

    if (isMoon) {
      // Soft moonlight halo
      const glow = ctx.createRadialGradient(0, 0, sun.radius * 0.4, 0, 0, sun.radius * 2.2);
      glow.addColorStop(0, 'rgba(226, 232, 240, 0.35)');
      glow.addColorStop(1, 'rgba(226, 232, 240, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, sun.radius * 2.2, 0, Math.PI * 2);
      ctx.fill();

      // Crescent cartoon moon
      ctx.fillStyle = '#fef9c3';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, sun.radius * 0.85, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Subtle moon craters
      ctx.fillStyle = '#e5dea0';
      ctx.beginPath();
      ctx.arc(-10, -8, 6, 0, Math.PI * 2);
      ctx.arc(10, 8, 8, 0, Math.PI * 2);
      ctx.arc(6, -12, 4, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Rotating cartoon rays
      const rayCount = 12;
      ctx.save();
      ctx.rotate(t * (sun.heatwave ? 0.9 : 0.25));
      ctx.fillStyle = sun.heatwave ? '#f97316' : '#facc15';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      for (let i = 0; i < rayCount; i++) {
        ctx.rotate((Math.PI * 2) / rayCount);
        ctx.beginPath();
        ctx.moveTo(sun.radius - 2, -7);
        ctx.lineTo(sun.radius + (sun.heatwave ? 22 : 14), 0);
        ctx.lineTo(sun.radius - 2, 7);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();

      // Sun body
      const grad = ctx.createRadialGradient(-8, -8, 4, 0, 0, sun.radius);
      grad.addColorStop(0, sun.heatwave ? '#fef08a' : '#fef9c3');
      grad.addColorStop(1, sun.heatwave ? '#ef4444' : '#f59e0b');
      ctx.fillStyle = grad;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(0, 0, sun.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Expressive sun face!
      ctx.fillStyle = INK;
      if (sun.heatwave) {
        // Angry squinting eyes
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-16, -8);
        ctx.lineTo(-5, -3);
        ctx.moveTo(16, -8);
        ctx.lineTo(5, -3);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(-10, 0, 3.5, 0, Math.PI * 2);
        ctx.arc(10, 0, 3.5, 0, Math.PI * 2);
        ctx.fill();
        // Open yelling mouth
        ctx.fillStyle = '#7f1d1d';
        ctx.beginPath();
        ctx.ellipse(0, 14, 11, 8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        // Cool cartoon sunglasses!
        ctx.fillStyle = '#18181b';
        ctx.fillRect(-19, -9, 15, 10);
        ctx.fillRect(4, -9, 15, 10);
        ctx.fillRect(-4, -6, 8, 3);
        ctx.fillStyle = 'rgba(255,255,255,0.4)';
        ctx.fillRect(-16, -7, 4, 3);
        ctx.fillRect(7, -7, 4, 3);
        // Chill smile
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 6, 9, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  private drawHorizonIslands(ctx: CanvasRenderingContext2D, worldWidth: number, centerX: number): void {
    const nf = this.island.sun.nightFactor;
    ctx.fillStyle = lerpColor('#5aa7c7', '#1c2c52', nf);
    // Left distant silhouette
    ctx.beginPath();
    ctx.moveTo(0, WATER_LEVEL);
    ctx.quadraticCurveTo(worldWidth * 0.11, WATER_LEVEL - 48, worldWidth * 0.22, WATER_LEVEL);
    ctx.closePath();
    ctx.fill();

    // Right distant silhouette
    ctx.beginPath();
    ctx.moveTo(worldWidth * 0.78, WATER_LEVEL);
    ctx.quadraticCurveTo(worldWidth * 0.89, WATER_LEVEL - 60, worldWidth, WATER_LEVEL);
    ctx.closePath();
    ctx.fill();

    // Subtle horizon line shimmer
    ctx.fillStyle = `rgba(255,255,255,${0.18 * (1 - nf * 0.7)})`;
    ctx.fillRect(0, WATER_LEVEL - 2, worldWidth, 3);
    void centerX;
  }

  private drawCloud(ctx: CanvasRenderingContext2D, c: Cloud, t: number): void {
    ctx.save();
    ctx.translate(c.x, c.y);

    const flash = c.chargeFlash > 0 ? 0.5 : 0;
    const baseFill = c.isStorm
      ? lerpColor('#3f4656', '#fef08a', flash)
      : lerpColor('#ffffff', '#cbd5e1', this.island.sun.nightFactor * 0.55);
    const shadeFill = c.isStorm ? '#262b38' : '#dbeafe';

    const w = c.width * 0.5;
    const h = c.height * 0.5;
    const puffs: [number, number, number][] = [
      [-w * 0.48, h * 0.16, h * 0.64],
      [-w * 0.16, -h * 0.14, h * 0.84],
      [w * 0.24, -h * 0.04, h * 0.72],
      [w * 0.52, h * 0.18, h * 0.56],
    ];

    // Pass 1: Outer dark cartoon outline silhouette (zero internal overlap seams!)
    ctx.fillStyle = INK;
    for (const [px, py, pr] of puffs) {
      ctx.beginPath();
      ctx.arc(px, py, pr + 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.roundRect(-w * 0.54, h * 0.08, w * 1.1, h * 0.72 + 2.8, h * 0.35);
    ctx.fill();

    // Pass 2: Clean interior cloud fill
    ctx.fillStyle = baseFill;
    for (const [px, py, pr] of puffs) {
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.roundRect(-w * 0.52, h * 0.1, w * 1.06, h * 0.68, h * 0.34);
    ctx.fill();

    // Soft underside shading
    ctx.fillStyle = shadeFill;
    ctx.beginPath();
    ctx.roundRect(-w * 0.46, h * 0.48, w * 0.94, h * 0.28, h * 0.14);
    ctx.fill();

    // Storm cloud electric icon cue!
    if (c.isStorm) {
      const pulse = 0.7 + 0.3 * Math.sin(t * 9 + c.id);
      ctx.fillStyle = `rgba(253, 224, 71, ${pulse})`;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(3, -8);
      ctx.lineTo(-7, 4);
      ctx.lineTo(0, 4);
      ctx.lineTo(-4, 15);
      ctx.lineTo(8, 1);
      ctx.lineTo(1, 1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawVolcanoBackdrop(ctx: CanvasRenderingContext2D, centerX: number, t: number): void {
    const crater = getVolcanoCrater(centerX);
    const erupting = this.island.volcano.erupting;
    const holdingNearCrater =
      this.input.grabTarget?.kind === 'islander' &&
      isInVolcanoCrater('volcano', this.input.pointerX, this.input.pointerY, centerX);

    ctx.save();
    // Volcano mountain body
    const grad = ctx.createLinearGradient(centerX, crater.y, centerX, WATER_LEVEL);
    grad.addColorStop(0, '#443532');
    grad.addColorStop(0.55, '#332826');
    grad.addColorStop(1, '#241c1a');

    ctx.fillStyle = grad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(centerX - 240, WATER_LEVEL - 12);
    ctx.quadraticCurveTo(centerX - 115, 360, crater.x - 54, crater.y);
    ctx.lineTo(crater.x + 54, crater.y);
    ctx.quadraticCurveTo(centerX + 115, 360, centerX + 240, WATER_LEVEL - 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Rocky ridge highlight
    ctx.fillStyle = 'rgba(255, 220, 190, 0.08)';
    ctx.beginPath();
    ctx.moveTo(crater.x - 44, crater.y + 4);
    ctx.lineTo(crater.x - 8, crater.y + 4);
    ctx.lineTo(centerX - 60, WATER_LEVEL - 40);
    ctx.lineTo(centerX - 170, WATER_LEVEL - 25);
    ctx.closePath();
    ctx.fill();

    // Glowing magma cracks running down cone
    const glowAlpha = erupting ? 0.95 : 0.45 + Math.sin(t * 3.2) * 0.15;
    ctx.strokeStyle = `rgba(255, 105, 20, ${glowAlpha})`;
    ctx.lineWidth = erupting ? 4.5 : 2.6;
    ctx.beginPath();
    ctx.moveTo(crater.x - 16, crater.y + 10);
    ctx.lineTo(crater.x - 32, crater.y + 62);
    ctx.lineTo(crater.x - 18, crater.y + 105);
    ctx.moveTo(crater.x + 18, crater.y + 12);
    ctx.lineTo(crater.x + 42, crater.y + 72);
    ctx.lineTo(crater.x + 28, crater.y + 125);
    ctx.stroke();

    // Glowing crater mouth & lava pool
    const craterGlow = ctx.createRadialGradient(
      crater.x,
      crater.y,
      8,
      crater.x,
      crater.y - 10,
      erupting || holdingNearCrater ? 105 : 72
    );
    craterGlow.addColorStop(
      0,
      erupting || holdingNearCrater ? 'rgba(255, 210, 60, 0.72)' : 'rgba(255, 110, 20, 0.36)'
    );
    craterGlow.addColorStop(1, 'rgba(255, 80, 0, 0)');
    ctx.fillStyle = craterGlow;
    ctx.beginPath();
    ctx.arc(crater.x, crater.y - 4, erupting || holdingNearCrater ? 105 : 72, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = erupting ? '#fef08a' : '#f97316';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.ellipse(crater.x, crater.y, 52, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Sacrifice cue ring when holding an islander
    if (this.input.grabTarget?.kind === 'islander') {
      ctx.strokeStyle = holdingNearCrater ? '#fef08a' : 'rgba(254, 240, 138, 0.65)';
      ctx.lineWidth = holdingNearCrater ? 3.5 : 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.ellipse(crater.x, crater.y, 62, 24, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  private drawBackOcean(ctx: CanvasRenderingContext2D, worldWidth: number, t: number): void {
    const nf = this.island.sun.nightFactor;
    ctx.fillStyle = lerpColor('#0284c7', '#0c2345', nf);
    ctx.beginPath();
    ctx.moveTo(-40, WORLD_HEIGHT + 40);
    for (let x = -40; x <= worldWidth + 40; x += 28) {
      const y = WATER_LEVEL - 4 + Math.sin(x * 0.018 + t * 2.1) * 4.5;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(worldWidth + 40, WORLD_HEIGHT + 40);
    ctx.closePath();
    ctx.fill();
  }

  private drawIslandTerrain(
    ctx: CanvasRenderingContext2D,
    worldWidth: number,
    centerX: number
  ): void {
    const isSand = this.island.currentIsland === 'sand';
    const span = isSand ? 365 : 395;
    const startX = Math.max(-20, centerX - span);
    const endX = Math.min(worldWidth + 20, centerX + span);

    ctx.save();
    // Main island body fill
    const grad = ctx.createLinearGradient(0, WATER_LEVEL - 70, 0, WORLD_HEIGHT);
    if (isSand) {
      grad.addColorStop(0, '#fcd34d');
      grad.addColorStop(0.28, '#f59e0b');
      grad.addColorStop(0.6, '#b45309');
      grad.addColorStop(1, '#78350f');
    } else {
      grad.addColorStop(0, '#574c48');
      grad.addColorStop(0.32, '#3d3431');
      grad.addColorStop(0.7, '#292220');
      grad.addColorStop(1, '#181412');
    }

    ctx.fillStyle = grad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(startX, WORLD_HEIGHT + 20);
    for (let x = startX; x <= endX; x += 12) {
      ctx.lineTo(x, getTerrainHeight(this.island.currentIsland, x, centerX));
    }
    ctx.lineTo(endX, WORLD_HEIGHT + 20);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Top turf / sunlit sand rim highlight
    ctx.strokeStyle = isSand ? '#fef3c7' : '#786d68';
    ctx.lineWidth = 4;
    ctx.beginPath();
    let started = false;
    for (let x = startX + 36; x <= endX - 36; x += 10) {
      const y = getTerrainHeight(this.island.currentIsland, x, centerX) + 3;
      if (y < WATER_LEVEL - 4) {
        if (!started) {
          ctx.moveTo(x, y);
          started = true;
        } else {
          ctx.lineTo(x, y);
        }
      }
    }
    ctx.stroke();

    // Decorative pebbles / grass tufts
    if (isSand) {
      const grassOffsets = [-190, -110, 42, 130, 195];
      ctx.fillStyle = '#4d7c0f';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      for (const ox of grassOffsets) {
        const gx = centerX + ox;
        const gy = getTerrainHeight('sand', gx, centerX);
        ctx.beginPath();
        ctx.moveTo(gx - 8, gy + 2);
        ctx.lineTo(gx - 12, gy - 10);
        ctx.lineTo(gx - 2, gy);
        ctx.lineTo(gx + 1, gy - 13);
        ctx.lineTo(gx + 5, gy);
        ctx.lineTo(gx + 12, gy - 8);
        ctx.lineTo(gx + 9, gy + 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    } else {
      // Glowing ember rocks on volcano shore
      const rockOffsets = [-165, -45, 72, 145];
      for (const ox of rockOffsets) {
        const rx = centerX + ox;
        const ry = getTerrainHeight('volcano', rx, centerX) + 4;
        ctx.fillStyle = '#292220';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(rx, ry, 14, 7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  private drawCraters(ctx: CanvasRenderingContext2D): void {
    for (const c of this.entities.craters) {
      const alpha = Math.min(1, c.life / 2);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#291711';
      ctx.strokeStyle = '#ea580c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(c.x, c.y + 3, c.radius, c.radius * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawPalmTree(ctx: CanvasRenderingContext2D, palm: PalmTree, centerX: number): void {
    const crown = this.island.getPalmCrownPosition(palm, centerX);
    const midX = (crown.baseX + crown.x) * 0.5 + palm.lean * 22;
    const midY = (crown.baseY + crown.y) * 0.5;

    ctx.save();
    // Curved segmented trunk
    ctx.strokeStyle = INK;
    ctx.lineWidth = 17;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(crown.baseX, crown.baseY + 4);
    ctx.quadraticCurveTo(midX, midY, crown.x, crown.y);
    ctx.stroke();

    ctx.strokeStyle = palm.charred ? '#292524' : '#9a5b2c';
    ctx.lineWidth = 11.5;
    ctx.beginPath();
    ctx.moveTo(crown.baseX, crown.baseY + 4);
    ctx.quadraticCurveTo(midX, midY, crown.x, crown.y);
    ctx.stroke();

    // Hanging coconuts
    if (!palm.charred && palm.coconuts > 0) {
      const cocoOffsets = [
        [-9, 8],
        [9, 9],
        [0, 14],
      ];
      ctx.fillStyle = '#5c3317';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      for (let i = 0; i < palm.coconuts; i++) {
        const [ox, oy] = cocoOffsets[i];
        ctx.beginPath();
        ctx.arc(crown.x + ox, crown.y + oy, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Lush palm fronds (unless charred)
    if (!palm.charred) {
      const frondAngles = [-2.55, -2.0, -1.25, -0.55, 0.05, 0.55];
      for (let i = 0; i < frondAngles.length; i++) {
        const a = frondAngles[i] + palm.swayOffset * 0.006;
        const len = i % 2 === 0 ? 58 : 48;
        ctx.save();
        ctx.translate(crown.x, crown.y);
        ctx.rotate(a);
        ctx.fillStyle = palm.burning ? '#d97706' : i % 2 === 0 ? '#16a34a' : '#22c55e';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(len * 0.52, -16, len, 6);
        ctx.quadraticCurveTo(len * 0.5, 4, 0, 5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  private drawTikiStatue(ctx: CanvasRenderingContext2D, centerX: number, t: number): void {
    const pos = this.island.getTikiPosition(centerX);
    const laserActive = this.powers.laser.active;

    ctx.save();
    ctx.translate(pos.x, pos.y + 4);

    // Carved wooden totem body
    ctx.fillStyle = '#7c4521';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.roundRect(-22, -78, 44, 78, 8);
    ctx.fill();
    ctx.stroke();

    // Lighter wood bevel
    ctx.fillStyle = '#9a5b2f';
    ctx.fillRect(-16, -72, 12, 66);

    // Tiki crown notches
    ctx.fillStyle = '#653517';
    ctx.beginPath();
    ctx.moveTo(-24, -76);
    ctx.lineTo(-14, -90);
    ctx.lineTo(-4, -76);
    ctx.lineTo(4, -92);
    ctx.lineTo(14, -76);
    ctx.lineTo(24, -88);
    ctx.lineTo(22, -74);
    ctx.lineTo(-22, -74);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Carved brow
    ctx.fillStyle = '#4a250f';
    ctx.fillRect(-19, -63, 38, 7);

    // Eyes (glow crimson when Laser power is firing!)
    const eyeFill = laserActive
      ? '#ff2a2a'
      : this.island.sun.nightFactor > 0.5
        ? `rgba(250, 204, 21, ${0.65 + Math.sin(t * 4) * 0.25})`
        : '#fef08a';
    ctx.fillStyle = eyeFill;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(-9, -52, 6.5, 5, -0.15, 0, Math.PI * 2);
    ctx.ellipse(9, -52, 6.5, 5, 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Carved nose
    ctx.fillStyle = '#5c3015';
    ctx.beginPath();
    ctx.moveTo(0, -48);
    ctx.lineTo(-7, -34);
    ctx.lineTo(7, -34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Wide grimacing tiki mouth with carved teeth
    ctx.fillStyle = '#241106';
    ctx.beginPath();
    ctx.roundRect(-15, -26, 30, 14, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f5e6c8';
    for (let tx = -11; tx <= 8; tx += 7) {
      ctx.fillRect(tx, -25, 4, 5);
      ctx.fillRect(tx, -18, 4, 5);
    }

    ctx.restore();
  }

  private drawCampfire(ctx: CanvasRenderingContext2D, centerX: number, t: number): void {
    const pos = this.island.getCampfirePosition(centerX);
    ctx.save();
    ctx.translate(pos.x, pos.y + 2);

    // Warm night firelight aura
    if (this.island.campfire.lit) {
      const aura = ctx.createRadialGradient(0, -12, 4, 0, -12, 76);
      aura.addColorStop(0, 'rgba(255, 160, 40, 0.42)');
      aura.addColorStop(1, 'rgba(255, 120, 20, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, -12, 76, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crossed logs
    ctx.strokeStyle = INK;
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-14, -1);
    ctx.lineTo(14, -7);
    ctx.moveTo(14, -1);
    ctx.lineTo(-14, -7);
    ctx.stroke();

    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 5;
    ctx.stroke();

    // Stone ring
    ctx.fillStyle = '#78716c';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    for (const sx of [-16, -6, 6, 16]) {
      ctx.beginPath();
      ctx.ellipse(sx, 2, 6, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Animated cartoon flames
    if (this.island.campfire.lit) {
      const sway = Math.sin(t * 14) * 3;
      ctx.fillStyle = '#ef4444';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-11, -5);
      ctx.quadraticCurveTo(-12, -24, sway, -32);
      ctx.quadraticCurveTo(12, -24, 11, -5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.moveTo(-6, -5);
      ctx.quadraticCurveTo(-6, -16, sway * 0.6, -21);
      ctx.quadraticCurveTo(6, -16, 6, -5);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  private drawIslander(
    ctx: CanvasRenderingContext2D,
    guy: Islander,
    centerX: number,
    t: number
  ): void {
    ctx.save();

    // Ground shadow when on land
    const gy = getTerrainHeight(this.island.currentIsland, guy.x, centerX);
    if (gy < WATER_LEVEL - 4 && guy.state !== 'SWIMMING') {
      const h = Math.max(0, gy - guy.y);
      const shadowScale = Math.max(0.2, 1 - h / 260);
      ctx.fillStyle = `rgba(20, 12, 6, ${0.26 * shadowScale})`;
      ctx.beginPath();
      ctx.ellipse(guy.x, gy + 1, 15 * shadowScale, 4.5 * shadowScale, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.translate(guy.x, guy.y);

    // Parachute canopy while respawning from sky
    if (guy.parachuteOpen) {
      ctx.save();
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-10, -14);
      ctx.lineTo(-24, -46);
      ctx.moveTo(10, -14);
      ctx.lineTo(24, -46);
      ctx.moveTo(0, -16);
      ctx.lineTo(0, -48);
      ctx.stroke();

      ctx.fillStyle = '#ef4444';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, -44, 28, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.arc(0, -44, 28, Math.PI * 1.33, Math.PI * 1.67);
      ctx.lineTo(0, -44);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    ctx.rotate(guy.angle);
    ctx.scale(guy.facing * guy.scale * guy.squashX, guy.scale * guy.squashY);

    // Electrocuted X-ray blinking skeleton!
    const showSkeleton =
      guy.state === 'ELECTROCUTED' && Math.floor(t * 24) % 2 === 0;

    if (showSkeleton) {
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(-12, -26, 24, 40, 11);
      ctx.fill();
      ctx.stroke();

      // White cartoon skull & ribs
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(0, -15, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(-3, -16, 2.5, 0, Math.PI * 2);
      ctx.arc(4, -16, 2.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.lineTo(0, 10);
      ctx.moveTo(-7, -1);
      ctx.lineTo(7, -1);
      ctx.moveTo(-6, 4);
      ctx.lineTo(6, 4);
      ctx.stroke();
      ctx.restore();
      return;
    }

    // Animated limbs
    const isMoving =
      guy.state === 'WALKING' ||
      guy.state === 'PANICKING' ||
      guy.state === 'BURNING' ||
      guy.state === 'GRABBED' ||
      guy.state === 'AIRBORNE' ||
      guy.state === 'SWIMMING' ||
      (guy.state === 'INTERACTING' && guy.activity === 'dancing');
    const swing = isMoving ? Math.sin(guy.walkCycle) * 7 : 0;

    // Legs
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-5, 10);
    ctx.lineTo(-5 - swing * 0.7, 17);
    ctx.moveTo(5, 10);
    ctx.lineTo(5 + swing * 0.7, 17);
    ctx.stroke();

    ctx.strokeStyle = guy.skinColor;
    ctx.lineWidth = 3.2;
    ctx.stroke();

    // Arms (raised in panic / grabbed / praying / burning!)
    const armsUp =
      guy.state === 'PANICKING' ||
      guy.state === 'GRABBED' ||
      guy.state === 'AIRBORNE' ||
      guy.state === 'BURNING' ||
      guy.state === 'SWIMMING' ||
      (guy.state === 'INTERACTING' && (guy.activity === 'praying' || guy.activity === 'dancing'));
    const armY = armsUp ? -14 + Math.sin(guy.walkCycle * 1.3) * 4 : 4 + swing * 0.4;

    ctx.strokeStyle = INK;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(-10, -2);
    ctx.lineTo(-16, armY);
    ctx.moveTo(10, -2);
    ctx.lineTo(16, armY);
    ctx.stroke();

    ctx.strokeStyle = guy.skinColor;
    ctx.lineWidth = 3;
    ctx.stroke();

    // Cute rounded cartoon body + head capsule
    const bodyColor =
      guy.hitFlash > 0
        ? '#ffffff'
        : guy.state === 'BURNING'
          ? '#fb923c'
          : guy.skinColor;
    ctx.fillStyle = bodyColor;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.roundRect(-12, -25, 24, 36, 12);
    ctx.fill();
    ctx.stroke();

    // Grass skirt / tribal loincloth
    ctx.fillStyle = guy.skirtColor;
    ctx.beginPath();
    ctx.moveTo(-12, 2);
    ctx.lineTo(12, 2);
    ctx.lineTo(14, 12);
    ctx.lineTo(7, 9);
    ctx.lineTo(0, 13);
    ctx.lineTo(-7, 9);
    ctx.lineTo(-14, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Optional Hat / Accessory
    this.drawIslanderHat(ctx, guy.hat);

    // Expressive Face
    this.drawIslanderFace(ctx, guy, t);

    // Activity props (fishing pole, coconut, Zzz)
    if (guy.state === 'INTERACTING') {
      if (guy.activity === 'fishing') {
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(12, -2);
        ctx.lineTo(36, -16);
        ctx.stroke();
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(36, -16);
        ctx.lineTo(38, 22);
        ctx.stroke();
      } else if (guy.activity === 'eating') {
        ctx.fillStyle = '#5c3317';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(10, -2, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (guy.activity === 'sleeping') {
        ctx.save();
        ctx.scale(guy.facing, 1); // keep Z upright
        ctx.fillStyle = '#e0f2fe';
        ctx.font = 'bold 12px Fredoka, sans-serif';
        const bob = Math.sin(t * 3 + guy.id) * 4;
        ctx.fillText('Z', 10, -28 + bob);
        ctx.font = 'bold 9px Fredoka, sans-serif';
        ctx.fillText('z', 19, -36 + bob);
        ctx.restore();
      }
    }

    // Translucent ice cube casing when FROZEN!
    if (guy.state === 'FROZEN') {
      ctx.fillStyle = 'rgba(103, 232, 249, 0.56)';
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.roundRect(-19, -32, 38, 52, 6);
      ctx.fill();
      ctx.stroke();
      // Ice specular highlight streaks
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-13, -24);
      ctx.lineTo(-4, -14);
      ctx.moveTo(-12, -12);
      ctx.lineTo(4, 4);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawIslanderHat(ctx: CanvasRenderingContext2D, hat: Islander['hat']): void {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    if (hat === 'leaf') {
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.ellipse(0, -26, 14, 5, -0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (hat === 'feather') {
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.ellipse(-5, -31, 4, 11, -0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (hat === 'flower') {
      ctx.fillStyle = '#f472b6';
      ctx.beginPath();
      ctx.arc(8, -24, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(8, -24, 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (hat === 'bandana') {
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(-12, -23, 24, 5);
      ctx.strokeRect(-12, -23, 24, 5);
    }
  }

  private drawIslanderFace(ctx: CanvasRenderingContext2D, guy: Islander, t: number): void {
    const eyeY = -14;
    if (guy.expression === 'sleep') {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(-3, eyeY, 3, 0, Math.PI);
      ctx.moveTo(4, eyeY);
      ctx.arc(7, eyeY, 3, 0, Math.PI);
      ctx.stroke();
      return;
    }

    if (guy.expression === 'dizzy' || guy.expression === 'dead') {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.2;
      // X eyes
      ctx.beginPath();
      ctx.moveTo(-6, eyeY - 3);
      ctx.lineTo(-1, eyeY + 3);
      ctx.moveTo(-1, eyeY - 3);
      ctx.lineTo(-6, eyeY + 3);
      ctx.moveTo(4, eyeY - 3);
      ctx.lineTo(9, eyeY + 3);
      ctx.moveTo(9, eyeY - 3);
      ctx.lineTo(4, eyeY + 3);
      ctx.stroke();
    } else if (guy.isBlinking && guy.expression === 'happy') {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-6, eyeY);
      ctx.lineTo(0, eyeY);
      ctx.moveTo(3, eyeY);
      ctx.lineTo(9, eyeY);
      ctx.stroke();
    } else {
      // Big cartoon white eyes!
      const eyeR = guy.expression === 'scared' ? 4.8 : 4.0;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(-2.5, eyeY, eyeR, 0, Math.PI * 2);
      ctx.arc(6.5, eyeY, eyeR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Pupils
      const pShift = guy.expression === 'scared' ? Math.sin(t * 25) * 0.8 : 1.2;
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(-2.5 + pShift, eyeY, guy.expression === 'scared' ? 1.5 : 1.9, 0, Math.PI * 2);
      ctx.arc(6.5 + pShift, eyeY, guy.expression === 'scared' ? 1.5 : 1.9, 0, Math.PI * 2);
      ctx.fill();
    }

    // Mouth
    if (guy.expression === 'scared') {
      ctx.fillStyle = '#7f1d1d';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(2, -5, 4.2, 4.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (guy.expression === 'frozen') {
      ctx.strokeStyle = '#0369a1';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-2, -5);
      ctx.lineTo(6, -5);
      ctx.stroke();
    } else if (guy.expression === 'dizzy') {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-2, -5);
      ctx.quadraticCurveTo(2, -8, 6, -4);
      ctx.stroke();
    } else {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(2, -7, 4.2, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    }
  }

  private drawShark(ctx: CanvasRenderingContext2D, shark: Shark, t: number): void {
    ctx.save();
    ctx.translate(shark.x, shark.y);
    ctx.scale(shark.facing, 1);

    const chomp = shark.chompTimer > 0;
    const bob = Math.sin(t * 4 + (shark.side === 'left' ? 0 : 2)) * 2.5;
    ctx.translate(0, bob);

    // Body silhouette
    ctx.fillStyle = '#475569';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-38, 2);
    ctx.quadraticCurveTo(-10, -16, 28, -4);
    ctx.lineTo(38, 4);
    ctx.lineTo(22, 12);
    ctx.quadraticCurveTo(-12, 16, -38, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Tall menacing dorsal fin poking above waves!
    ctx.beginPath();
    ctx.moveTo(-10, -10);
    ctx.quadraticCurveTo(-2, -34, 8, -32);
    ctx.quadraticCurveTo(5, -18, 10, -10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Tail fin
    ctx.beginPath();
    ctx.moveTo(-35, 2);
    ctx.lineTo(-50, -12);
    ctx.lineTo(-45, 3);
    ctx.lineTo(-50, 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // White belly
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.ellipse(2, 8, 20, 5, 0, 0, Math.PI);
    ctx.fill();

    // Chomping jaws!
    if (chomp || shark.state === 'chase') {
      ctx.fillStyle = '#991b1b';
      ctx.beginPath();
      ctx.moveTo(14, 2);
      ctx.lineTo(34, -2);
      ctx.lineTo(28, 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(18, 1);
      ctx.lineTo(21, 6);
      ctx.lineTo(24, 0);
      ctx.lineTo(27, 6);
      ctx.lineTo(30, -1);
      ctx.closePath();
      ctx.fill();
    }

    // Angry eye
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(16, -4, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(17, -4, 1.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawTRex(ctx: CanvasRenderingContext2D, rex: TRex, t: number): void {
    ctx.save();
    ctx.translate(rex.x, rex.y);
    ctx.scale(rex.facing, 1);

    const step = Math.sin(rex.walkCycle) * 10;
    const chompOpen = rex.chompTimer > 0 ? 0.42 : 0.08 + Math.sin(t * 5) * 0.04;
    const bodyFill =
      rex.hitFlash > 0 || (rex.shockTimer > 0 && Math.floor(t * 20) % 2 === 0)
        ? '#fef08a'
        : '#15803d';

    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;

    // Thick tail
    ctx.fillStyle = bodyFill;
    ctx.beginPath();
    ctx.moveTo(-18, -4);
    ctx.quadraticCurveTo(-55, -8, -72, 6);
    ctx.quadraticCurveTo(-46, 16, -16, 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Stomping legs
    ctx.beginPath();
    ctx.roundRect(-14 + step * 0.6, 12, 13, 24, 5);
    ctx.roundRect(2 - step * 0.6, 12, 13, 24, 5);
    ctx.fill();
    ctx.stroke();

    // Main torso
    ctx.beginPath();
    ctx.ellipse(0, 0, 26, 22, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Light belly stripe
    ctx.fillStyle = '#bef264';
    ctx.beginPath();
    ctx.ellipse(6, 5, 16, 12, -0.25, 0, Math.PI * 2);
    ctx.fill();

    // Tiny hilarious T-Rex arm!
    ctx.fillStyle = bodyFill;
    ctx.beginPath();
    ctx.roundRect(18, -4, 14, 6, 3);
    ctx.fill();
    ctx.stroke();

    // Big cartoon head & jaws
    ctx.save();
    ctx.translate(18, -26);
    ctx.fillStyle = bodyFill;
    ctx.beginPath();
    ctx.roundRect(-14, -18, 42, 22, 9);
    ctx.fill();
    ctx.stroke();

    // Lower jaw rotating on chomp
    ctx.save();
    ctx.translate(-2, 4);
    ctx.rotate(chompOpen);
    ctx.fillStyle = '#166534';
    ctx.beginPath();
    ctx.roundRect(0, 0, 30, 10, 4);
    ctx.fill();
    ctx.stroke();
    // Teeth!
    ctx.fillStyle = '#ffffff';
    for (let tx = 4; tx <= 24; tx += 6) {
      ctx.beginPath();
      ctx.moveTo(tx, 0);
      ctx.lineTo(tx + 3, -5);
      ctx.lineTo(tx + 5, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Fierce yellow eye
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(4, -9, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(5.5, -9, 2.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }

  private drawBeeSwarm(ctx: CanvasRenderingContext2D, x: number, y: number, phase: number): void {
    ctx.save();
    for (let i = 0; i < 8; i++) {
      const a = phase * (1 + (i % 3) * 0.2) + i * 0.85;
      const rx = 14 + (i % 3) * 7;
      const ry = 10 + (i % 2) * 7;
      const bx = x + Math.cos(a) * rx;
      const by = y + Math.sin(a * 1.4) * ry;

      // Tiny fluttering wings
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.ellipse(bx - 1, by - 4, 3.5, 2, -0.4, 0, Math.PI * 2);
      ctx.ellipse(bx + 2, by - 4, 3.5, 2, 0.4, 0, Math.PI * 2);
      ctx.fill();

      // Yellow/black body
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(bx, by, 5, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = INK;
      ctx.fillRect(bx - 1.5, by - 3, 2, 6);
    }
    ctx.restore();
  }

  private drawMeteor(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    angle: number
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    // Fiery tail cone
    const tailGrad = ctx.createLinearGradient(0, 0, -110, 0);
    tailGrad.addColorStop(0, 'rgba(254, 240, 138, 0.95)');
    tailGrad.addColorStop(0.45, 'rgba(249, 115, 22, 0.78)');
    tailGrad.addColorStop(1, 'rgba(220, 38, 38, 0)');
    ctx.fillStyle = tailGrad;
    ctx.beginPath();
    ctx.moveTo(0, -radius * 1.15);
    ctx.lineTo(-115, 0);
    ctx.lineTo(0, radius * 1.15);
    ctx.closePath();
    ctx.fill();

    // Molten rock core
    ctx.fillStyle = '#451a03';
    ctx.strokeStyle = '#fb923c';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(4, -3, radius * 0.45, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawFrontOcean(ctx: CanvasRenderingContext2D, worldWidth: number, t: number): void {
    const nf = this.island.sun.nightFactor;

    if (this.island.oceanFrozen) {
      // Glossy cartoon frozen ice crust!
      const grad = ctx.createLinearGradient(0, WATER_LEVEL - 4, 0, WORLD_HEIGHT);
      grad.addColorStop(0, '#cffafe');
      grad.addColorStop(0.18, '#67e8f9');
      grad.addColorStop(1, '#0e7490');
      ctx.fillStyle = grad;
      ctx.fillRect(-40, WATER_LEVEL - 3, worldWidth + 80, WORLD_HEIGHT - WATER_LEVEL + 40);

      // Thick ice sheet top rim
      ctx.fillStyle = '#ecfeff';
      ctx.strokeStyle = '#0891b2';
      ctx.lineWidth = 2.5;
      ctx.fillRect(-40, WATER_LEVEL - 6, worldWidth + 80, 14);
      ctx.beginPath();
      ctx.moveTo(-40, WATER_LEVEL - 6);
      ctx.lineTo(worldWidth + 40, WATER_LEVEL - 6);
      ctx.moveTo(-40, WATER_LEVEL + 8);
      ctx.lineTo(worldWidth + 40, WATER_LEVEL + 8);
      ctx.stroke();
      return;
    }

    // Translucent layered tropical water
    const grad = ctx.createLinearGradient(0, WATER_LEVEL, 0, WORLD_HEIGHT);
    grad.addColorStop(0, lerpColorAlpha('#0ea5e9', '#123163', nf, 0.76));
    grad.addColorStop(0.45, lerpColorAlpha('#0284c7', '#0c234a', nf, 0.86));
    grad.addColorStop(1, lerpColorAlpha('#075985', '#061530', nf, 0.95));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-40, WORLD_HEIGHT + 40);
    for (let x = -40; x <= worldWidth + 40; x += 24) {
      const y = WATER_LEVEL + Math.sin(x * 0.024 - t * 2.8) * 5.5;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(worldWidth + 40, WORLD_HEIGHT + 40);
    ctx.closePath();
    ctx.fill();

    // Subtle sunlit underwater wave bands
    ctx.strokeStyle = lerpColorAlpha('#7dd3fc', '#38bdf8', nf, 0.22);
    ctx.lineWidth = 3;
    for (let row = 0; row < 2; row++) {
      ctx.beginPath();
      const baseY = WATER_LEVEL + 32 + row * 44;
      for (let x = 20; x < worldWidth - 20; x += 150) {
        const shift = ((t * (18 + row * 10) + x) % (worldWidth + 80)) - 40;
        ctx.moveTo(shift, baseY);
        ctx.quadraticCurveTo(shift + 32, baseY - 5, shift + 64, baseY);
      }
      ctx.stroke();
    }

    // Bright seafoam crest line
    ctx.strokeStyle =
      this.island.oceanElectrifiedTimer > 0
        ? '#fef08a'
        : lerpColorAlpha('#e0f7ff', '#94c5eb', nf, 0.86);
    ctx.lineWidth = this.island.oceanElectrifiedTimer > 0 ? 4 : 3.2;
    ctx.beginPath();
    for (let x = -40; x <= worldWidth + 40; x += 24) {
      const y =
        WATER_LEVEL +
        Math.sin(x * 0.024 - t * 2.8) * 5.5 +
        (this.island.oceanElectrifiedTimer > 0 ? (Math.random() - 0.5) * 8 : 0);
      if (x === -40) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  private drawTornado(ctx: CanvasRenderingContext2D): void {
    const tor = this.powers.tornado;
    ctx.save();
    const layers = 14;
    for (let i = 0; i < layers; i++) {
      const ratio = i / (layers - 1); // 0 = bottom tip, 1 = wide top
      const y = tor.y + 40 - ratio * 240;
      const rx = (12 + ratio * 74) * tor.strength;
      const ry = (5 + ratio * 15) * tor.strength;
      const wobble = Math.sin(tor.phase + i * 0.65) * (6 + ratio * 18);
      ctx.fillStyle = `rgba(226, 232, 240, ${0.22 + (1 - ratio) * 0.25})`;
      ctx.strokeStyle = `rgba(100, 116, 139, ${0.55 * tor.strength})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(tor.x + wobble, y, Math.max(2, rx), Math.max(2, ry), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawLaser(ctx: CanvasRenderingContext2D): void {
    const l = this.powers.laser;
    ctx.save();
    ctx.lineCap = 'round';
    // Outer crimson glow
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.48)';
    ctx.lineWidth = 18 + Math.sin(l.pulse) * 4;
    ctx.beginPath();
    ctx.moveTo(l.originX - 8, l.originY);
    ctx.lineTo(l.targetX, l.targetY);
    ctx.moveTo(l.originX + 8, l.originY);
    ctx.lineTo(l.targetX, l.targetY);
    ctx.stroke();

    // Bright incandescent core
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(l.originX - 8, l.originY);
    ctx.lineTo(l.targetX, l.targetY);
    ctx.moveTo(l.originX + 8, l.originY);
    ctx.lineTo(l.targetX, l.targetY);
    ctx.stroke();

    // Target flare
    ctx.fillStyle = '#fef9c3';
    ctx.beginPath();
    ctx.arc(l.targetX, l.targetY, 12 + Math.sin(l.pulse * 1.4) * 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawMagnetAura(ctx: CanvasRenderingContext2D, t: number): void {
    ctx.save();
    for (let i = 0; i < 3; i++) {
      const r = 18 + ((t * 95 + i * 32) % 96);
      const alpha = Math.max(0, 1 - r / 114);
      ctx.strokeStyle = `rgba(192, 132, 252, ${alpha * 0.85})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(this.powers.magnetX, this.powers.magnetY, 114 - r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawLightningBolts(ctx: CanvasRenderingContext2D): void {
    for (const bolt of this.entities.bolts) {
      const alpha = bolt.life / bolt.maxLife;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 10;
      ctx.beginPath();
      bolt.points.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3.5;
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D): void {
    const pool = this.particles.pool;
    for (let i = 0; i < pool.length; i++) {
      const p = pool[i];
      if (!p.active) continue;
      const progress = 1 - p.life / p.maxLife;
      const size = lerp(p.size, p.endSize, progress);
      if (size <= 0.3) continue;

      ctx.save();
      ctx.globalAlpha = p.alpha;
      if (p.kind === 'ripple') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, size, size * 0.26, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.kind === 'star') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.fillStyle = p.color;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.2;
        this.drawStarPath(ctx, size, size * 0.45, 5);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawStarPath(
    ctx: CanvasRenderingContext2D,
    outerR: number,
    innerR: number,
    points: number
  ): void {
    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (i * Math.PI) / points - Math.PI / 2;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
  }

  private drawGhosts(ctx: CanvasRenderingContext2D): void {
    for (const g of this.entities.ghosts) {
      const alpha = Math.min(0.88, (g.life / g.maxLife) * 1.4);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(g.x, g.y);

      // Halo
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(0, -24, 9, 3, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Ghost sheet
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -8, 12, Math.PI, 0);
      ctx.lineTo(12, 10);
      ctx.lineTo(6, 6);
      ctx.lineTo(0, 11);
      ctx.lineTo(-6, 6);
      ctx.lineTo(-12, 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Little O-face
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.arc(-4, -9, 2, 0, Math.PI * 2);
      ctx.arc(4, -9, 2, 0, Math.PI * 2);
      ctx.arc(0, -3, 2.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }
}
