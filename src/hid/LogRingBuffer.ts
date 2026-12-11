import type { HidLogEntry, LogFilterLevel } from "../types/domain.js";

export class LogRingBuffer {
  readonly capacity: number;
  private readonly buffer: Array<HidLogEntry | undefined>;
  private head = 0;
  private count = 0;
  private totalPushed = 0;

  constructor(capacity = 300) {
    this.capacity = Math.max(1, Math.floor(capacity));
    this.buffer = new Array<HidLogEntry | undefined>(this.capacity);
  }

  get size(): number {
    return this.count;
  }

  get sequence(): number {
    return this.totalPushed;
  }

  push(entry: HidLogEntry): void {
    const writeIndex = (this.head + this.count) % this.capacity;
    if (this.count < this.capacity) {
      this.buffer[writeIndex] = entry;
      this.count += 1;
    } else {
      this.buffer[this.head] = entry;
      this.head = (this.head + 1) % this.capacity;
    }
    this.totalPushed += 1;
  }

  clear(): void {
    this.buffer.fill(undefined);
    this.head = 0;
    this.count = 0;
    this.totalPushed = 0;
  }

  toArray(): HidLogEntry[] {
    const out = new Array<HidLogEntry>(this.count);
    for (let i = 0; i < this.count; i += 1) {
      out[i] = this.buffer[(this.head + i) % this.capacity]!;
    }
    return out;
  }

  sliceFromSequence(startSequence: number): HidLogEntry[] {
    const earliestAvailable = this.totalPushed - this.count;
    const clampedStart = Math.max(earliestAvailable, startSequence);
    const takeCount = Math.max(0, this.totalPushed - clampedStart);
    const offsetInRing = this.count - takeCount;
    const out = new Array<HidLogEntry>(takeCount);
    for (let i = 0; i < takeCount; i += 1) {
      out[i] = this.buffer[(this.head + offsetInRing + i) % this.capacity]!;
    }
    return out;
  }
}

export function filterLogsByLevel(logs: readonly HidLogEntry[], level: LogFilterLevel): HidLogEntry[] {
  if (level === "ALL") return logs as HidLogEntry[];
  if (level === "ERROR") {
    return logs.filter((entry) => entry.direction === "ERROR" || entry.direction === "WARN");
  }
  return logs.filter((entry) => entry.direction === level);
}
