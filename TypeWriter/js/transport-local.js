// Local transport: two tabs in the same browser act as the two desks.
// Shared state lives in localStorage; live events go over BroadcastChannel.
// Same interface as transport-supabase.js.
export class LocalTransport {
  constructor() { this.h = {}; this.code = null; this.bc = null; }
  on(ev, cb) { (this.h[ev] ||= []).push(cb); }
  emit(ev, d) { (this.h[ev] || []).forEach(f => f(d)); }
  key(code = this.code) { return 'tw:room:' + code; }
  load(code) { return JSON.parse(localStorage.getItem(this.key(code)) || 'null'); }
  save(r) { localStorage.setItem(this.key(r.code), JSON.stringify(r)); }
  post(type, data) { this.bc?.postMessage({ type, data }); }

  async roomExists(code) { return !!this.load(code); }
  async createRoom(code) {
    this.save({ code, members: [], items: [], presence: {}, meetDate: null, createdAt: Date.now() });
  }
  async join(code, me) {
    const r = this.load(code);
    if (!r) throw new Error('No desk with that code.');
    if (!r.members.find(m => m.id === me.id)) {
      if (r.members.length >= 2) throw new Error('That desk pair already has two people.');
      r.members.push({ id: me.id, name: me.name });
      this.save(r);
    }
    this.code = code;
    this.bc = new BroadcastChannel('tw-' + code);
    this.bc.onmessage = e => this.emit(e.data.type, e.data.data);
    this.post('members', r.members);
    return r;
  }
  async sendItem(item) {
    const r = this.load(); r.items.push(item); this.save(r);
    this.post('item', item);
  }
  async updateItem(item) {
    const r = this.load(); const i = r.items.findIndex(x => x.id === item.id);
    if (i >= 0) r.items[i] = item; else r.items.push(item);
    this.save(r); this.post('itemUpdate', item);
  }
  async setPresence(p) {
    const r = this.load(); if (!r) return;
    r.presence ||= {}; r.presence[p.id] = p; this.save(r);
    this.post('presence', p);
  }
  typing(id) { this.post('typing', { id }); }
  async setRoomField(k, v) {
    const r = this.load(); r[k] = v; this.save(r); this.post('room', { k, v });
  }
}
