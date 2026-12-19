/* Canvas coordinates use CSS pixels. All polygon transformations use ShapeLab.math. */
(function (lab) {
  "use strict";

  const light = {
    paper: "#FFFFFF", grid: "#E4E4E7", minor: "#F3F3F4", axis: "#27272A", tick: "#64646C",
    warped: "rgba(217,119,6,0.25)", ghost: "#71717A", ghostFill: "rgba(113,113,122,0.07)",
    edge: "#D97706", fill: "rgba(251,191,36,0.28)", point: "#FFF8DB", label: "#92400E",
    i: "#DC2626", j: "#2563EB", eigen: "#7C3AED"
  };
  const dark = {
    paper: "#232425", grid: "#454645", minor: "#2F3031", axis: "#EEECE5", tick: "#BFBEBB",
    warped: "rgba(251,191,36,0.27)", ghost: "#B1B1B7", ghostFill: "rgba(190,190,194,0.08)",
    edge: "#FBBF24", fill: "rgba(251,191,36,0.25)", point: "#302915", label: "#FFE299",
    i: "#FF7878", j: "#80AAFF", eigen: "#C4A0FF"
  };
  const font = '11px Consolas, "Courier New", monospace';
  const labelFont = 'bold 11px Consolas, "Courier New", monospace';
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const finitePoint = point => point.every(Number.isFinite);

  /** Pick a 1, 2 or 5 multiple of a power of ten for evenly spaced major ticks. */
  function tickStep(target) {
    const decade = 10 ** Math.floor(Math.log10(target));
    const fraction = target / decade;
    if (fraction <= 1.5) return decade;
    if (fraction <= 3.5) return 2 * decade;
    if (fraction <= 7.5) return 5 * decade;
    return 10 * decade;
  }

  function numberLabel(value) {
    if (value !== 0 && (Math.abs(value) < 0.001 || Math.abs(value) >= 10000)) {
      return value.toExponential(1);
    }
    return String(Number(value.toFixed(3)));
  }

  /** Intersect the infinite screen-space line p + t·v with the four plot edges. */
  function clipLine(point, direction, width, height) {
    if (!finitePoint(point) || !finitePoint(direction)) return null;
    let start = -Infinity;
    let end = Infinity;
    for (const [axis, limit] of [[0, width], [1, height]]) {
      const p = point[axis], v = direction[axis];
      if (Math.abs(v) < 1e-13) {
        if (p < 0 || p > limit) return null;
        continue;
      }
      const t0 = -p / v, t1 = (limit - p) / v;
      start = Math.max(start, Math.min(t0, t1));
      end = Math.min(end, Math.max(t0, t1));
    }
    if (!Number.isFinite(start) || !Number.isFinite(end) || start > end) return null;
    return [start, end].map(t => [point[0] + t * direction[0], point[1] + t * direction[1]]);
  }

  class Renderer {
    /** All view callbacks are optional. Zoom is reported as a percentage of the home scale. */
    constructor(canvas, callbacks = {}) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.callbacks = callbacks;
      this.zoomFactor = 1;
      this.pan = [0, 0];
      this.width = 0;
      this.height = 0;
      this.state = null;
      this.drag = null;
      this.pointers = new Map();
      this.pinch = null;
      this.listen();
      this.observer = new ResizeObserver(() => this.draw(this.state));
      this.observer.observe(canvas);
      window.addEventListener("resize", () => this.draw(this.state));
    }

    /** Map world (x,y) to the screen, where positive y points down. */
    screen([x, y]) {
      return [this.origin[0] + x * this.scale, this.origin[1] - y * this.scale];
    }

    /** Undo the pixel projection to recover the world coordinate under the pointer. */
    world([x, y]) {
      return [(x - this.origin[0]) / this.scale, (this.origin[1] - y) / this.scale];
    }

    pointer(event) {
      const rect = this.canvas.getBoundingClientRect();
      return [event.clientX - rect.left, event.clientY - rect.top];
    }

    /** Anchor wheel zoom at the cursor. Toolbar zoom uses the center of the plot. */
    zoom(factor, anchor = [this.width / 2, this.height / 2]) {
      if (!Number.isFinite(factor) || factor <= 0 || !this.origin) return;
      const next = clamp(this.zoomFactor * factor, 0.2, 8);
      const ratio = next / this.zoomFactor;
      this.pan[0] += (this.origin[0] - anchor[0]) * (ratio - 1);
      this.pan[1] += (this.origin[1] - anchor[1]) * (ratio - 1);
      this.zoomFactor = next;
      this.draw(this.state);
      this.callbacks.onViewChange?.(Math.round(100 * next));
    }

    /** Restore the centered origin and the initial world-unit scale. */
    recenter() {
      this.pan = [0, 0];
      this.zoomFactor = 1;
      this.draw(this.state);
      this.callbacks.onViewChange?.(100);
    }

    listen() {
      const canvas = this.canvas;
      canvas.style.touchAction = "none";
      canvas.addEventListener("wheel", event => {
        event.preventDefault();
        const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? this.height : 1;
        const at = this.pointer(event);
        this.zoom(Math.exp(clamp(-event.deltaY * unit * 0.0015, -1, 1)), at);
        if (this.origin) this.callbacks.onPointer?.(this.world(at));
      }, { passive: false });
      const seedPinch = () => {
        const [a, b] = [...this.pointers.values()];
        return {
          distance: Math.hypot(b[0] - a[0], b[1] - a[1]),
          mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
        };
      };
      canvas.addEventListener("pointerdown", event => {
        if ((event.pointerType === "mouse" && event.button !== 0) || !this.origin) return;
        const start = this.pointer(event);
        this.pointers.set(event.pointerId, start);
        canvas.setPointerCapture(event.pointerId);
        if (this.pointers.size === 1) {
          this.drag = { id: event.pointerId, start, pan: [...this.pan], moved: false };
          canvas.style.cursor = this.state.drawMode ? "crosshair" : "grabbing";
        } else if (this.pointers.size === 2) {
          this.drag = null;
          this.pinch = seedPinch();
        } else {
          this.drag = null;
          this.pinch = null;
        }
      });
      canvas.addEventListener("pointermove", event => {
        if (!this.origin) return;
        const point = this.pointer(event);
        if (this.pointers.has(event.pointerId)) this.pointers.set(event.pointerId, point);
        if (this.pinch && this.pointers.size === 2) {
          const next = seedPinch();
          this.pan[0] += next.mid[0] - this.pinch.mid[0];
          this.pan[1] += next.mid[1] - this.pinch.mid[1];
          const ratio = this.pinch.distance > 0 ? next.distance / this.pinch.distance : 1;
          this.pinch = next;
          this.origin = [this.width / 2 + this.pan[0], this.height / 2 + this.pan[1]];
          if (next.distance > 0 && Math.abs(ratio - 1) > 1e-4) this.zoom(ratio, next.mid);
          else this.draw(this.state);
          return;
        }
        if (this.drag?.id === event.pointerId) {
          const dx = point[0] - this.drag.start[0], dy = point[1] - this.drag.start[1];
          if (Math.hypot(dx, dy) > 4) this.drag.moved = true;
          if (this.drag.moved) {
            this.pan = [this.drag.pan[0] + dx, this.drag.pan[1] + dy];
            this.draw(this.state);
          }
        }
        this.callbacks.onPointer?.(this.world(point));
      });
      const finish = (event, allowClick) => {
        const hadPointer = this.pointers.delete(event.pointerId);
        if (hadPointer && canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
        this.pinch = this.pointers.size === 2 ? seedPinch() : null;
        if (this.drag?.id !== event.pointerId) return;
        const point = this.pointer(event);
        const distance = Math.hypot(point[0] - this.drag.start[0], point[1] - this.drag.start[1]);
        const clicked = allowClick && !this.drag.moved && distance <= 4;
        this.drag = null;
        canvas.style.cursor = this.state.drawMode ? "crosshair" : "grab";
        if (clicked && this.state.drawMode) {
          this.callbacks.onAddPoint?.(this.world(point).map(value => Number(value.toFixed(2))));
        }
      };
      canvas.addEventListener("pointerup", event => finish(event, true));
      canvas.addEventListener("pointercancel", event => finish(event, false));
      canvas.addEventListener("lostpointercapture", event => finish(event, false));
      canvas.addEventListener("pointerleave", () => this.callbacks.onPointer?.(null));
    }

    /** Redraw the current scene; only device-pixel scaling is delegated to the canvas transform. */
    draw(state) {
      this.state = state;
      if (!state) return;
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) return;
      this.width = rect.width;
      this.height = rect.height;
      const dpr = window.devicePixelRatio || 1;
      const width = Math.round(this.width * dpr), height = Math.round(this.height * dpr);
      if (this.canvas.width !== width) this.canvas.width = width;
      if (this.canvas.height !== height) this.canvas.height = height;
      this.ctx.setTransform(width / this.width, 0, 0, height / this.height, 0, 0);
      this.ctx.lineJoin = "round";
      this.ctx.lineCap = "round";
      this.origin = [this.width / 2 + this.pan[0], this.height / 2 + this.pan[1]];
      this.scale = Math.min(this.width / 10.5, this.height / 9) * this.zoomFactor;
      this.step = tickStep(55 / this.scale);
      this.colors = state.dark ? dark : light;
      this.occupied = [];
      this.ctx.fillStyle = this.colors.paper;
      this.ctx.fillRect(0, 0, this.width, this.height);
      this.canvas.style.cursor = this.drag?.moved ? "grabbing" : state.drawMode ? "crosshair" : "grab";

      this.grid();
      if (state.layers.grid) this.warpedGrid(state.matrix);
      this.axes();
      if (state.layers.eigen) this.eigenLines(state.eigen);
      const points = state.points.map(p => this.screen(p));
      const mapped = state.points.map(p => this.screen(lab.math.transformPoint(state.matrix, p)));
      if (state.layers.ghost) this.polygon(points, true);
      this.polygon(mapped, false);
      if (state.layers.basis) this.basis(state.matrix);
      if (state.layers.labels) this.vertexLabels(mapped);
    }

    line(from, to, color, width = 1) {
      const ctx = this.ctx;
      ctx.beginPath();
      ctx.moveTo(...from);
      ctx.lineTo(...to);
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke();
    }

    /** Visit the visible indices only, so panning far from the origin costs the same. */
    ticks(spacing, visitX, visitY) {
      const [left, top] = this.world([0, 0]);
      const [right, bottom] = this.world([this.width, this.height]);
      const firstX = Math.ceil(left / spacing), firstY = Math.ceil(bottom / spacing);
      const countX = Math.ceil((right - left) / spacing) + 1;
      const countY = Math.ceil((top - bottom) / spacing) + 1;
      for (let i = 0; i < countX; i++) {
        const x = (firstX + i) * spacing;
        visitX(this.screen([x, 0])[0], x);
      }
      for (let i = 0; i < countY; i++) {
        const y = (firstY + i) * spacing;
        visitY(this.screen([0, y])[1], y);
      }
    }

    grid() {
      for (const [spacing, color] of [[this.step / 2, this.colors.minor], [this.step, this.colors.grid]]) {
        this.ticks(spacing,
          x => this.line([x, 0], [x, this.height], color),
          y => this.line([0, y], [this.width, y], color));
      }
    }

    /**
     * The image of a family of parallel grid lines stays parallel. Project their
     * spacing onto a unit normal to draw just the lines that meet the viewport.
     * Rank-one maps put every grid line on the same image line.
     */
    warpedGrid(matrix) {
      const base = this.screen(lab.math.transformPoint(matrix, [0, 0]));
      const pixelDirection = point => {
        const [x, y] = lab.math.multiplyVector(matrix, [...point, 0]);
        return [x * this.scale, -y * this.scale];
      };
      const i = pixelDirection([1, 0]), j = pixelDirection([0, 1]);
      const corners = [[0, 0], [this.width, 0], [0, this.height], [this.width, this.height]];
      const family = (direction, cross) => {
        const length = Math.hypot(...direction);
        if (!length) return;
        const normal = [-direction[1] / length, direction[0] / length];
        const project = ([x, y]) => x * normal[0] + y * normal[1];
        const originOffset = project(base);
        const pitch = Math.abs(project(cross) * this.step);
        if (pitch <= 1e-9) {
          const segment = clipLine(base, direction, this.width, this.height);
          if (segment) this.line(...segment, this.colors.warped, 1.5);
          return;
        }
        // Skip intermediate lines when compression would color entire pixels.
        const spacing = pitch * Math.max(1, Math.ceil(16 / pitch));
        const distances = corners.map(project);
        const near = Math.min(...distances), far = Math.max(...distances);
        const offset = originOffset % spacing;
        const first = offset + Math.ceil((near - offset) / spacing) * spacing;
        const count = Math.ceil((far - near) / spacing) + 1;
        for (let k = 0; k < count; k++) {
          const level = first + k * spacing;
          const anchor = [normal[0] * level, normal[1] * level];
          const segment = clipLine(anchor, direction, this.width, this.height);
          if (segment) this.line(...segment, this.colors.warped);
        }
      };
      family(i, j);
      family(j, i);
    }

    axes() {
      const [ox, oy] = this.origin;
      const { width, height, ctx, colors } = this;
      this.line([0, oy], [width, oy], colors.axis, 1.25);
      this.line([ox, height], [ox, 0], colors.axis, 1.25);
      ctx.font = font;
      ctx.fillStyle = colors.tick;
      ctx.textBaseline = "middle";
      this.ticks(this.step, (x, value) => {
        if (!value || x < 16 || x > width - 22) return;
        this.line([x, oy - 3], [x, oy + 3], colors.axis);
        ctx.textAlign = "center";
        ctx.fillText(numberLabel(value), x, oy + 14);
      }, (y, value) => {
        if (!value || y < 22 || y > height - 16) return;
        this.line([ox - 3, y], [ox + 3, y], colors.axis);
        ctx.textAlign = "right";
        ctx.fillText(numberLabel(value), ox - 8, y);
      });
      ctx.textAlign = "right";
      ctx.fillText("0", ox - 7, oy + 13);
      this.line([width - 9, oy - 4], [width - 2, oy], colors.axis, 1.3);
      this.line([width - 9, oy + 4], [width - 2, oy], colors.axis, 1.3);
      this.line([ox - 4, 9], [ox, 2], colors.axis, 1.3);
      this.line([ox + 4, 9], [ox, 2], colors.axis, 1.3);
      ctx.font = 'italic bold 15px Georgia, serif';
      ctx.fillStyle = colors.axis;
      ctx.fillText("x", width - 8, oy - 13);
      ctx.textAlign = "left";
      ctx.fillText("y", ox + 9, 12);
    }

    /** An open boundary of length one or two draws as a point or a segment. */
    polygon(points, ghost) {
      if (!points.length || !points.every(finitePoint)) return;
      const { ctx, colors } = this;
      ctx.beginPath();
      ctx.moveTo(...points[0]);
      for (const p of points.slice(1)) ctx.lineTo(...p);
      if (points.length > 2) {
        ctx.closePath();
        ctx.fillStyle = ghost ? colors.ghostFill : colors.fill;
        ctx.fill();
      }
      ctx.strokeStyle = ghost ? colors.ghost : colors.edge;
      ctx.lineWidth = ghost ? 1.8 : 2.8;
      ctx.setLineDash(ghost ? [6, 5] : []);
      ctx.stroke();
      ctx.setLineDash([]);
      for (const [x, y] of points) {
        ctx.beginPath();
        ctx.arc(x, y, ghost ? 2.5 : 4, 0, 2 * Math.PI);
        ctx.fillStyle = ghost ? colors.paper : colors.point;
        ctx.fill();
        ctx.lineWidth = ghost ? 1.2 : 2.4;
        ctx.stroke();
      }
    }

    /** Draw one label near its anchor. Prefer an unoccupied on-screen position. */
    label(text, anchor, offsets, color, background, badge = false) {
      const { ctx } = this;
      ctx.font = labelFont;
      const width = Math.ceil(ctx.measureText(text).width) + (badge ? 14 : 8);
      const height = badge ? 20 : 17;
      const intersects = (a, b) =>
        a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
      const positions = offsets.map(([x, y]) => ({
        x: anchor[0] + x - (x < 0 ? width : 0),
        y: anchor[1] + y - height / 2, w: width, h: height
      }));
      const onScreen = p => p.x >= 1 && p.y >= 1 && p.x + width < this.width && p.y + height < this.height;
      const visible = positions.filter(onScreen);
      if (!visible.length) return;
      const pos = visible.find(p => this.occupied.every(box => !intersects(p, box))) || visible[0];
      this.occupied.push(pos);
      ctx.fillStyle = background;
      ctx.beginPath();
      ctx.roundRect(pos.x, pos.y, width, height, badge ? 9 : 4);
      ctx.fill();
      ctx.fillStyle = color;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, pos.x + width / 2, pos.y + height / 2 + 0.5);
    }

    vertexLabels(points) {
      if (!points.length || !points.every(finitePoint)) return;
      const center = points.reduce(([x, y], p) => [x + p[0] / points.length, y + p[1] / points.length], [0, 0]);
      points.forEach((p, index) => {
        const dx = p[0] < center[0] ? -7 : 7, dy = p[1] < center[1] ? -12 : 12;
        this.label("V" + (index + 1), p,
          [[dx, dy], [-dx, dy], [dx, -dy], [-dx, -dy], [dx, 2.5 * dy], [-dx, -2.5 * dy]],
          this.colors.label, this.colors.point);
      });
    }

    /** Vectors have homogeneous w=0, so translation drops out of both basis images. */
    basis(matrix) {
      const { ctx, colors } = this;
      for (const [v, symbol, color, offsets] of [
        [[1, 0, 0], "î", colors.i, [[5, 15], [5, -12], [-5, 14]]],
        [[0, 1, 0], "ĵ", colors.j, [[5, -12], [-5, -12], [5, 12]]]
      ]) {
        const [x, y] = lab.math.multiplyVector(matrix, v);
        const tip = this.screen([x, y]);
        if (!finitePoint(tip)) continue;
        const length = Math.hypot(x, y);
        this.line(this.origin, tip, color, 2.5);
        if (length) {
          const ux = x / length, uy = -y / length;
          const head = Math.min(10, length * this.scale);
          const bx = tip[0] - head * ux, by = tip[1] - head * uy;
          ctx.beginPath();
          ctx.moveTo(...tip);
          ctx.lineTo(bx - uy * head * 0.44, by + ux * head * 0.44);
          ctx.lineTo(bx + uy * head * 0.44, by - ux * head * 0.44);
          ctx.closePath();
          ctx.fillStyle = color;
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(...tip, 3.5, 0, 2 * Math.PI);
          ctx.strokeStyle = color;
          ctx.stroke();
        }
        this.label(symbol + " (" + numberLabel(x) + ", " + numberLabel(y) + ")",
          tip, offsets, color, colors.paper);
      }
    }

    /** Real eigenvectors span invariant lines of the linear part through (0,0). */
    eigenLines(eigen) {
      if (!eigen || eigen.kind === "complex") return;
      eigen.vectors.forEach(([x, y], index) => {
        const segment = clipLine(this.origin, [x, -y], this.width, this.height);
        if (!segment) return;
        this.ctx.setLineDash([7, 5]);
        this.line(...segment, this.colors.eigen, 1.7);
        this.ctx.setLineDash([]);
        const anchor = segment[0].map((start, i) => start + 0.78 * (segment[1][i] - start));
        const tag = eigen.vectors.length === 1 ? "λ₁,₂" : ["λ₁", "λ₂"][index];
        this.label(tag, anchor, [[5, -12], [-5, 12], [-5, -12], [5, 12]],
          this.colors.paper, this.colors.eigen, true);
      });
    }
  }

  lab.Renderer = Renderer;
})(globalThis.ShapeLab = globalThis.ShapeLab || {});
