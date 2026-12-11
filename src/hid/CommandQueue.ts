import { SessionDetachedError } from "../protocol/errors.js";

export class CommandQueue {
  private tail: Promise<unknown> = Promise.resolve();
  private epoch = 0;

  get version(): number {
    return this.epoch;
  }

  advanceEpoch(): number {
    this.epoch += 1;
    return this.epoch;
  }

  reset(): void {
    this.epoch = 0;
    this.tail = Promise.resolve();
  }

  enqueue<T>(operation: () => Promise<T>, isSessionOpen: () => boolean): Promise<T> {
    const scheduledEpoch = this.epoch;
    const next = this.tail.then(() => {
      if (!isSessionOpen() || scheduledEpoch !== this.epoch) {
        throw new SessionDetachedError("not_connected");
      }
      return operation();
    });
    this.tail = next.catch(() => undefined);
    return next;
  }
}
