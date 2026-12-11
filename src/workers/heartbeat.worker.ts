let heartbeatTimerId: ReturnType<typeof setInterval> | null = null;
let pollTimerId: ReturnType<typeof setInterval> | null = null;

function clearTimers(): void {
  if (heartbeatTimerId) {
    clearInterval(heartbeatTimerId);
    heartbeatTimerId = null;
  }
  if (pollTimerId) {
    clearInterval(pollTimerId);
    pollTimerId = null;
  }
}

self.onmessage = (
  event: MessageEvent<{ type?: string; interval?: number; pollInterval?: number }>,
) => {
  const { type, interval, pollInterval } = event.data || {};
  if (type === "start") {
    clearTimers();
    heartbeatTimerId = setInterval(() => {
      self.postMessage({ type: "tick", timestamp: Date.now() });
    }, interval || 15000);
    if (typeof pollInterval === "number" && pollInterval > 0) {
      pollTimerId = setInterval(() => {
        self.postMessage({ type: "poll", timestamp: Date.now() });
      }, pollInterval);
    }
  } else if (type === "stop") {
    clearTimers();
  }
};
