// The room owns its calendar. All timing below is monotonic and independent of
// the client/OS timezone. Engine throughput is measured, never assumed.
class WorldClock {
  constructor({now = () => Number(process.hrtime.bigint()) / 1e6, snapshot = null} = {}) {
    this.now = now;
    this.players = new Map();
    this.samples = [];
    this.anchorAt = now();
    this.anchorTicks = 0;
    this.rate = 0;
    this.initialized = false;
    this.calibrated = false;
    this.active = false;
    if (snapshot) this.restore(snapshot);
  }
  current(at = this.now()) {
    return this.initialized ? this.anchorTicks + (this.active && this.calibrated ? Math.max(0, at - this.anchorAt) * this.rate / 1000 : 0) : 0;
  }
  setActive(active) {
    const at = this.now();
    this.anchorTicks = this.current(at); this.anchorAt = at;
    this.active = !!active;
  }
  forget(playerId) { this.players.delete(String(playerId)); }
  probe(playerId, value, at = this.now()) {
    if (!/^\d+$/.test(String(value))) throw RangeError('invalid-clock-ticks');
    const ticks = Number(value);
    if (!Number.isSafeInteger(ticks) || ticks < 0 || !Number.isFinite(at)) throw RangeError('invalid-clock-ticks');
    const id = String(playerId), previous = this.players.get(id);
    if (previous && (at < previous.at || ticks < previous.ticks)) throw RangeError('clock-sample-regressed');
    if (!this.initialized) {this.initialized = true; this.anchorTicks = ticks; this.anchorAt = at;}
    const before = this.current(at);
    if (this.calibrated && ticks - before > 54000) throw RangeError('clock-sample-forward-outlier');
    if (previous) {
      const elapsed = at - previous.at, delta = ticks - previous.ticks;
      // An idle rebase can jump the reported calendar. Such a sample promotes
      // the reference but must not be mistaken for faster normal simulation.
      const previousWasBehind = this.calibrated && previous.canonical - previous.ticks > Math.max(4, this.rate / 2);
      const candidate = elapsed > 0 ? delta * 1000 / elapsed : 0;
      const reasonable = candidate >= 0.05 && candidate <= 1000 &&
        (!this.calibrated || (candidate >= this.rate / 2 && candidate <= this.rate * 2));
      if (elapsed >= 1000 && elapsed <= 30000 && delta > 0 && !previousWasBehind && reasonable) {
        this.samples.push(candidate); if (this.samples.length > 9) this.samples.shift();
        const sorted = this.samples.slice().sort((a, b) => a - b);
        const measured = sorted[Math.floor(sorted.length / 2)];
        this.anchorTicks = before; this.anchorAt = at;
        this.rate = this.calibrated ? Math.min(this.rate * 1.05, Math.max(this.rate * 0.95, measured)) : measured;
        this.calibrated = true;
      }
    }
    // The reference never rewinds a world which has already executed actions.
    // Advancing it is a server decision, bounded against impossible jumps.
    if (ticks > this.current(at)) {this.anchorTicks = ticks; this.anchorAt = at;}
    this.players.set(id, {ticks, at, canonical: this.current(at)});
    return {ticks: String(Math.floor(this.current(at))), calibrated: this.calibrated, rate: this.rate};
  }
  snapshot() {
    return {version: 1, ticks: String(Math.floor(this.current())), rate: this.rate, calibrated: this.calibrated, initialized: this.initialized};
  }
  restore(value) {
    if (!value || value.version !== 1 || !/^\d+$/.test(String(value.ticks)) || !Number.isSafeInteger(Number(value.ticks)) ||
        Number(value.ticks) < 0 || !Number.isFinite(value.rate) || value.rate < 0 || value.rate > 1000 || (value.calibrated && value.rate < 0.05))
      throw RangeError('invalid-clock-snapshot');
    this.anchorTicks = Number(value.ticks); this.rate = value.rate;
    this.calibrated = !!value.calibrated; this.initialized = !!value.initialized;
    this.anchorAt = this.now(); this.active = false;
    this.players.clear(); this.samples.length = 0;
    return this;
  }
}
module.exports = {WorldClock};
