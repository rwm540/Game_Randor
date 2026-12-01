/**
 * Zero-allocation 2D Spatial Hash Grid using flat Int32Array linked lists.
 * Dynamically grows capacity as entity counts grow — imposes zero fixed unit caps.
 */
export class SpatialGrid {
  private cellSize: number;
  private cols = 1;
  private rows = 1;
  private cellHeads = new Int32Array(0);
  private nextInCell = new Int32Array(0);
  private queryResultBuf = new Int32Array(256);

  constructor(cellSize = 140) {
    this.cellSize = Math.max(32, cellSize);
  }

  public clear(worldWidth: number, worldHeight: number, itemCount: number): void {
    const nextCols = Math.max(1, Math.ceil(worldWidth / this.cellSize));
    const nextRows = Math.max(1, Math.ceil(worldHeight / this.cellSize));
    const totalCells = nextCols * nextRows;

    this.cols = nextCols;
    this.rows = nextRows;

    if (this.cellHeads.length < totalCells) {
      this.cellHeads = new Int32Array(totalCells);
    }
    this.cellHeads.fill(-1, 0, totalCells);

    if (this.nextInCell.length < itemCount) {
      let cap = Math.max(128, this.nextInCell.length || 128);
      while (cap < itemCount) cap *= 2;
      this.nextInCell = new Int32Array(cap);
    }
  }

  public insert(index: number, x: number, y: number): void {
    const cx = Math.max(0, Math.min(this.cols - 1, (x / this.cellSize) | 0));
    const cy = Math.max(0, Math.min(this.rows - 1, (y / this.cellSize) | 0));
    const cellIdx = cy * this.cols + cx;
    this.nextInCell[index] = this.cellHeads[cellIdx];
    this.cellHeads[cellIdx] = index;
  }

  /**
   * Populates internal reusable Int32Array with indices inside the AABB around (x, y) +/- radius
   * and returns the number of hits found (avoiding per-query array allocations).
   * Note: Only iterate the returned slice synchronously before the next queryBox() call on this grid.
   */
  public queryRadius(x: number, y: number, radius: number): number {
    const minCx = Math.max(0, ((x - radius) / this.cellSize) | 0);
    const maxCx = Math.min(this.cols - 1, ((x + radius) / this.cellSize) | 0);
    const minCy = Math.max(0, ((y - radius) / this.cellSize) | 0);
    const maxCy = Math.min(this.rows - 1, ((y + radius) / this.cellSize) | 0);

    let count = 0;
    const heads = this.cellHeads;
    const nextArr = this.nextInCell;

    for (let cy = minCy; cy <= maxCy; cy++) {
      const rowOff = cy * this.cols;
      for (let cx = minCx; cx <= maxCx; cx++) {
        let idx = heads[rowOff + cx];
        while (idx !== -1) {
          if (count >= this.queryResultBuf.length) {
            const grown = new Int32Array(this.queryResultBuf.length * 2);
            grown.set(this.queryResultBuf);
            this.queryResultBuf = grown;
          }
          this.queryResultBuf[count++] = idx;
          idx = nextArr[idx];
        }
      }
    }
    return count;
  }

  public getResultBuffer(): Int32Array {
    return this.queryResultBuf;
  }
}
