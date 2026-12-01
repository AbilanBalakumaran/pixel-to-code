// Precise WAAPI-synchronized Timeline Engine for embedded CSS SVG animations

export class TimelineEngine {
  constructor({ onTick, onStateChange }) {
    this.svgEl = null;
    this.duration = 9.0;
    this.currentTime = 0;
    this.isPlaying = false;
    this.loop = true;
    this.speed = 1.0;
    this.fps = 24;
    this.onTick = onTick || (() => {});
    this.onStateChange = onStateChange || (() => {});
    this._rafId = null;
    this._lastNow = 0;
  }

  attachSvg(svgEl, duration) {
    this.svgEl = svgEl;
    if (duration !== undefined) {
      this.duration = Math.max(0.5, duration);
    }
    this.applyCurrentStateToAnimations();
  }

  setDuration(duration) {
    this.duration = Math.max(0.5, Number(duration) || 5.0);
    if (this.currentTime > this.duration) {
      this.seek(this.duration);
    }
    this.onStateChange(this.getState());
  }

  setLoop(loop) {
    this.loop = Boolean(loop);
    this.onStateChange(this.getState());
  }

  setSpeed(speed) {
    this.speed = Math.max(0.1, Number(speed) || 1.0);
    if (this.svgEl) {
      for (const anim of this._getAnimations()) {
        try {
          anim.playbackRate = this.speed;
        } catch {
          // ignore
        }
      }
    }
    this.onStateChange(this.getState());
  }

  setFps(fps) {
    this.fps = Math.max(1, Number(fps) || 24);
    this.onStateChange(this.getState());
  }

  getState() {
    return {
      isPlaying: this.isPlaying,
      currentTime: this.currentTime,
      duration: this.duration,
      loop: this.loop,
      speed: this.speed,
      fps: this.fps
    };
  }

  _getAnimations() {
    if (!this.svgEl || typeof this.svgEl.getAnimations !== 'function') return [];
    try {
      return this.svgEl.getAnimations({ subtree: true });
    } catch {
      return [];
    }
  }

  applyCurrentStateToAnimations() {
    const ms = Math.max(0, this.currentTime * 1000);
    const anims = this._getAnimations();
    for (const anim of anims) {
      try {
        anim.playbackRate = this.speed;
        anim.currentTime = ms;
        if (this.isPlaying) {
          anim.play();
        } else {
          anim.pause();
        }
      } catch {
        // ignore immutable or finished edge cases
      }
    }
  }

  seek(timeSeconds) {
    this.currentTime = Math.max(0, Math.min(this.duration, Number(timeSeconds) || 0));
    const ms = this.currentTime * 1000;
    const anims = this._getAnimations();
    for (const anim of anims) {
      try {
        anim.playbackRate = this.speed;
        anim.currentTime = ms;
        if (!this.isPlaying) {
          anim.pause();
        }
      } catch {
        // ignore
      }
    }
    this.onTick(this.currentTime);
  }

  play() {
    if (this.currentTime >= this.duration - 0.01) {
      this.currentTime = 0;
    }
    this.isPlaying = true;
    this._lastNow = performance.now();
    this.applyCurrentStateToAnimations();
    this._startLoop();
    this.onStateChange(this.getState());
  }

  pause() {
    this.isPlaying = false;
    this._stopLoop();
    const ms = this.currentTime * 1000;
    for (const anim of this._getAnimations()) {
      try {
        anim.pause();
        anim.currentTime = ms;
      } catch {
        // ignore
      }
    }
    this.onStateChange(this.getState());
  }

  togglePlay() {
    if (this.isPlaying) this.pause();
    else this.play();
  }

  restart() {
    this.currentTime = 0;
    this.play();
  }

  stepFrame(deltaFrames) {
    this.pause();
    const dt = deltaFrames / this.fps;
    this.seek(this.currentTime + dt);
  }

  _startLoop() {
    this._stopLoop();
    const tick = (now) => {
      if (!this.isPlaying) return;
      const dt = Math.min(0.1, (now - this._lastNow) / 1000);
      this._lastNow = now;
      this.currentTime += dt * this.speed;

      if (this.currentTime >= this.duration) {
        if (this.loop) {
          this.currentTime = 0;
          this.applyCurrentStateToAnimations();
        } else {
          this.currentTime = this.duration;
          this.onTick(this.currentTime);
          // Keep infinite secondary animations running continuously while holding finite animations at end
          this.isPlaying = false;
          this._stopLoop();
          this.onStateChange(this.getState());
          return;
        }
      }
      this.onTick(this.currentTime);
      this._rafId = requestAnimationFrame(tick);
    };
    this._rafId = requestAnimationFrame(tick);
  }

  _stopLoop() {
    if (this._rafId !== null) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
  }
}
