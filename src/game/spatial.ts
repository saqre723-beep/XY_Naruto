// Spatial Hash Grid — rebuilt each fixed step for O(1)-ish neighbour queries.
export class SpatialHash<T extends { x: number; y: number }> {
  private cell: number;
  private cols: number;
  private rows: number;
  private cells: T[][];

  constructor(w: number, h: number, cell = 32) {
    this.cell = cell;
    this.cols = Math.ceil(w / cell) + 1;
    this.rows = Math.ceil(h / cell) + 1;
    this.cells = Array.from({ length: this.cols * this.rows }, () => []);
  }

  clear(): void {
    for (const c of this.cells) c.length = 0;
  }

  insert(o: T): void {
    const cx = Math.min(this.cols - 1, Math.max(0, Math.floor(o.x / this.cell)));
    const cy = Math.min(this.rows - 1, Math.max(0, Math.floor(o.y / this.cell)));
    this.cells[cy * this.cols + cx].push(o);
  }

  /** Pushes every object whose cell overlaps the circle's bounding box into `out` (no exact test). */
  near(x: number, y: number, r: number, out: T[]): T[] {
    out.length = 0;
    const c = this.cell;
    const x0 = Math.max(0, Math.floor((x - r) / c));
    const x1 = Math.min(this.cols - 1, Math.floor((x + r) / c));
    const y0 = Math.max(0, Math.floor((y - r) / c));
    const y1 = Math.min(this.rows - 1, Math.floor((y + r) / c));
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        const arr = this.cells[cy * this.cols + cx];
        for (let i = 0; i < arr.length; i++) out.push(arr[i]);
      }
    }
    return out;
  }

  /** Exact circle query on object centres. */
  circle(x: number, y: number, r: number, out: T[]): T[] {
    this.near(x, y, r, out);
    const r2 = r * r;
    let n = 0;
    for (let i = 0; i < out.length; i++) {
      const o = out[i];
      const dx = o.x - x;
      const dy = o.y - y;
      if (dx * dx + dy * dy <= r2) out[n++] = o;
    }
    out.length = n;
    return out;
  }

  /** Cell with the most neighbours (3x3 window): returns its centre or null. */
  densest(minCount = 1): { x: number; y: number; n: number } | null {
    let best = -1;
    let bx = 0;
    let by = 0;
    for (let cy = 0; cy < this.rows; cy++) {
      for (let cx = 0; cx < this.cols; cx++) {
        let n = 0;
        for (let j = -1; j <= 1; j++) {
          for (let i = -1; i <= 1; i++) {
            const xx = cx + i;
            const yy = cy + j;
            if (xx < 0 || yy < 0 || xx >= this.cols || yy >= this.rows) continue;
            n += this.cells[yy * this.cols + xx].length;
          }
        }
        if (n > best) {
          best = n;
          bx = cx;
          by = cy;
        }
      }
    }
    if (best < minCount) return null;
    // average position of the enemies in that window
    let sx = 0;
    let sy = 0;
    let cnt = 0;
    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) {
        const xx = bx + i;
        const yy = by + j;
        if (xx < 0 || yy < 0 || xx >= this.cols || yy >= this.rows) continue;
        for (const o of this.cells[yy * this.cols + xx]) {
          sx += o.x;
          sy += o.y;
          cnt++;
        }
      }
    }
    if (!cnt) return null;
    return { x: sx / cnt, y: sy / cnt, n: cnt };
  }
}
