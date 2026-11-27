// Claims are kept until every actual recipient drains its local group.
class ActionCoordinator {
  constructor({finalize = () => {}, reject = () => {}, grant = () => {}, now = Date.now} = {}) {
    this.actions = new Map(); this.resources = new Map(); this.pending = new Map();
    this.finalize = finalize; this.reject = reject; this.grant = grant; this.now = now;
  }
  key(event) {return `${event.sim}:${event.actor}`;}
  conflicts(claims) {return [...new Set(claims.map(claim => this.resources.get(claim)).filter(Boolean))];}
  propose(event, claims, sessions) {
    const key = this.key(event), previous = this.actions.get(key);
    if (previous) return {existing: previous, granted: !previous.finalized};
    if (this.pending.has(key)) return {deferred: true};
    const conflicts = this.conflicts(claims);
    if (conflicts.length) {
      if (conflicts.every(action => action.event.sim === event.sim && action.ownerCompleted && !action.stopped) && this.pending.size < 128) {
        this.pending.set(key, {event, claims, sessions: new Set(sessions), deadline: this.now() + 15000});
        return {deferred: true};
      }
      return {rejected: true, reason: 'action-resources-busy'};
    }
    const action = {event, claims, expected: new Set(sessions), receipts: new Set(), ownerCompleted: false, stopped: false, finalized: false, stoppedAt: 0};
    this.actions.set(key, action); for (const claim of claims) this.resources.set(claim, action);
    return {granted: true, action};
  }
  busy(sim) {return this.resources.has(`sim:${sim}`);}
  finishPending(event, reason) {
    const key = this.key(event), waiting = this.pending.get(key); if (!waiting) return;
    this.pending.delete(key);
    // Keep a terminal identity just like admitted groups: retries must never
    // recreate a canceled, expired or disconnected unstarted root.
    this.actions.set(key, {event: waiting.event, claims: waiting.claims, expected: new Set(), receipts: new Set(),
      ownerCompleted: false, stopped: true, finalized: true, stoppedAt: this.now()});
    if (reason) this.reject(waiting.event, reason);
    this.finalize(waiting.event);
  }
  lifecycle(event) {
    const key = this.key(event), status = Number(BigInt(event.target) & 0xffffffffn), action = this.actions.get(key);
    if (!action) {
      if (status === 3 || status === 4) this.finishPending(event);
      return;
    }
    if (status === 2) action.ownerCompleted = true;
    if (status === 3 || status === 4) {action.stopped = true; action.stoppedAt ||= this.now();}
  }
  drained(event, session) {
    const action = this.actions.get(this.key(event)); if (!action || action.finalized) return;
    if (!action.expected.has(session)) throw Error('unexpected-drain-reporter');
    action.receipts.add(session); this.maybeFinalize(action);
  }
  maybeFinalize(action) {
    if (action.finalized || ![...action.expected].every(session => action.receipts.has(session))) return;
    action.finalized = true;
    for (const claim of action.claims) if (this.resources.get(claim) === action) this.resources.delete(claim);
    this.finalize(action.event); this.flush();
  }
  depart(session, sim) {
    // Normalize every pending recipient before releasing any active group:
    // maybeFinalize can flush and synchronously grant a waiting successor.
    for (const waiting of [...this.pending.values()]) {
      if (waiting.event.source === session) this.finishPending(waiting.event, 'source-disconnected');
      else if (waiting.claims.includes(`sim:${sim}`)) this.finishPending(waiting.event, 'participant-disconnected');
      else waiting.sessions.delete(session);
    }
    const affected = [];
    for (const action of this.actions.values()) {
      if (action.finalized) continue;
      const removed = action.expected.delete(session), participant = action.event.source === session || action.claims.includes(`sim:${sim}`);
      if (removed || participant) {
        if (participant && !action.stopped) {action.stopped = true; action.stoppedAt = this.now(); this.reject(action.event, 'participant-disconnected');}
        affected.push(action);
      }
    }
    for (const action of affected) this.maybeFinalize(action);
  }
  flush() {
    for (const [key, waiting] of [...this.pending]) {
      if (this.pending.get(key) !== waiting) continue;
      if (this.now() >= waiting.deadline) {this.finishPending(waiting.event, 'action-admission-timeout'); continue;}
      if (this.conflicts(waiting.claims).length) continue;
      this.pending.delete(key); const result = this.propose(waiting.event, waiting.claims, waiting.sessions);
      if (result.granted) this.grant(waiting.event, result.action);
    }
  }
}
module.exports = {ActionCoordinator};
