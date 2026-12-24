/**
 * Simple step player over a pure trace (array of immutable frames).
 * Handles Back, Next, Play/Pause, Reset, Speed, and ArrowLeft/ArrowRight keys.
 */
export class TracePlayer {
  constructor({ onChange } = {}) {
    this.frames = [];
    this.index = 0;
    this.playing = false;
    this.speed = 1;
    this._timer = null;
    this.onChange = onChange;

    this._onKeyDown = (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const tag = e.target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (document.querySelector(".info-drawer:not(.hidden)")) return;

      if (e.key === "ArrowLeft") {
        e.preventDefault();
        this.back();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        this.next();
      }
    };
    document.addEventListener("keydown", this._onKeyDown);
  }

  setFrames(frames, startIndex = 0) {
    this.pause();
    this.frames = Array.isArray(frames) ? frames : [];
    const max = Math.max(0, this.frames.length - 1);
    this.index = Math.min(Math.max(0, startIndex), max);
    this._emit();
  }

  get currentFrame() {
    return this.frames[this.index] || null;
  }

  canBack() {
    return this.index > 0;
  }

  canNext() {
    return this.index < this.frames.length - 1;
  }

  back() {
    this.pause();
    if (!this.canBack()) return false;
    this.index -= 1;
    this._emit();
    return true;
  }

  next() {
    if (!this.canNext()) {
      this.pause();
      return false;
    }
    this.index += 1;
    if (!this.canNext()) this.pause();
    this._emit();
    return true;
  }

  goTo(idx) {
    this.pause();
    const max = Math.max(0, this.frames.length - 1);
    this.index = Math.min(Math.max(0, idx), max);
    this._emit();
  }

  reset() {
    this.pause();
    this.index = 0;
    this._emit();
  }

  play() {
    if (this.playing) return;
    if (!this.canNext()) this.index = 0;
    this.playing = true;
    this._emit();
    const interval = Math.round(900 / this.speed);
    this._timer = setInterval(() => {
      if (!this.next()) {
        this.pause();
      }
    }, interval);
  }

  pause() {
    if (!this.playing && !this._timer) return;
    this.playing = false;
    if (this._timer) {
      clearInterval(this._timer);
      this._timer = null;
    }
    this._emit();
  }

  togglePlay() {
    if (this.playing) this.pause();
    else this.play();
  }

  toggleSpeed() {
    this.speed = this.speed === 1 ? 2 : 1;
    if (this.playing) {
      this.pause();
      this.play();
    } else {
      this._emit();
    }
    return this.speed;
  }

  destroy() {
    this.pause();
    document.removeEventListener("keydown", this._onKeyDown);
  }

  _emit() {
    if (typeof this.onChange === "function") {
      this.onChange({
        frame: this.currentFrame,
        index: this.index,
        total: this.frames.length,
        playing: this.playing,
        speed: this.speed,
        canBack: this.canBack(),
        canNext: this.canNext()
      });
    }
  }
}
