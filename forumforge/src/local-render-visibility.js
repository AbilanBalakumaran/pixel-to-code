export function createLocalRenderClock({ onTick, intervalMs = 1000 / 30 }) {
  let worker = null;
  let timer = null;
  let running = false;
  let objectUrl = '';

  const tick = () => {
    if (running) onTick();
  };

  return {
    start() {
      if (running) return;
      running = true;
      if (typeof Worker !== 'undefined' && typeof Blob !== 'undefined' && typeof URL !== 'undefined') {
        const source = `self.onmessage = (event) => {\n  if (event.data === 'start') {\n    self.timer = setInterval(() => self.postMessage('tick'), ${Number(intervalMs)});\n  }\n  if (event.data === 'stop') {\n    clearInterval(self.timer);\n    self.timer = null;\n  }\n};`;
        try {
          objectUrl = URL.createObjectURL(new Blob([source], { type: 'application/javascript' }));
          worker = new Worker(objectUrl);
          worker.onmessage = tick;
          worker.postMessage('start');
        } catch {
          if (worker) worker.terminate();
          worker = null;
          if (objectUrl) URL.revokeObjectURL(objectUrl);
          objectUrl = '';
        }
      }
      if (!worker) timer = window.setInterval(tick, intervalMs);
    },
    stop() {
      running = false;
      if (worker) {
        worker.postMessage('stop');
        worker.terminate();
        worker = null;
      }
      if (timer) {
        window.clearInterval(timer);
        timer = null;
      }
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
        objectUrl = '';
      }
    },
  };
}
