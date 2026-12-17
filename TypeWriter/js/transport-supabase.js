// Live transport between two devices, using Supabase (Postgres + Realtime).
// Same interface as transport-local.js. Tables: see supabase/schema.sql.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

export class SupabaseTransport {
  constructor(url, key) { this.sb = createClient(url, key); this.h = {}; this.code = null; this.ch = null; this.lastDb = 0; }
  on(ev, cb) { (this.h[ev] ||= []).push(cb); }
  emit(ev, d) { (this.h[ev] || []).forEach(f => f(d)); }
  cast(event, payload) { this.ch?.send({ type: 'broadcast', event, payload }); }

  async roomExists(code) {
    const { data } = await this.sb.from('rooms').select('code').eq('code', code).maybeSingle();
    return !!data;
  }
  async createRoom(code) {
    const { error } = await this.sb.from('rooms').insert({ code });
    if (error) throw new Error(error.message);
  }
  async join(code, me) {
    const sb = this.sb;
    const { data: room } = await sb.from('rooms').select('*').eq('code', code).maybeSingle();
    if (!room) throw new Error('No desk with that code.');
    const { data: members = [] } = await sb.from('members').select('id,name').eq('room_code', code);
    if (!members.find(m => m.id === me.id)) {
      if (members.length >= 2) throw new Error('That desk pair already has two people.');
      const { error } = await sb.from('members').insert({ id: me.id, room_code: code, name: me.name });
      if (error) throw new Error(error.message);
      members.push({ id: me.id, name: me.name });
    }
    this.code = code;
    const { data: items = [] } = await sb.from('items').select('data').eq('room_code', code).order('created_at');
    const { data: pres = [] } = await sb.from('presence').select('data').eq('room_code', code);

    const filter = `room_code=eq.${code}`;
    this.ch = sb.channel('room:' + code, { config: { broadcast: { self: false } } })
      .on('broadcast', { event: 'typing' }, ({ payload }) => this.emit('typing', payload))
      .on('broadcast', { event: 'presence' }, ({ payload }) => this.emit('presence', payload))
      .on('broadcast', { event: 'members' }, ({ payload }) => this.emit('members', payload))
      .on('broadcast', { event: 'room' }, ({ payload }) => this.emit('room', payload))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'items', filter }, p => this.emit('item', p.new.data))
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'items', filter }, p => this.emit('itemUpdate', p.new.data));
    await new Promise(res => this.ch.subscribe(s => { if (s === 'SUBSCRIBED') res(); }));
    this.cast('members', members);

    return {
      code, members,
      items: items.map(r => r.data),
      presence: Object.fromEntries(pres.map(r => [r.data.id, r.data])),
      meetDate: room.meet_date,
    };
  }
  async sendItem(item) {
    const { error } = await this.sb.from('items').insert({ id: item.id, room_code: this.code, created_at: new Date(item.createdAt).toISOString(), data: item });
    if (error) throw new Error(error.message);
  }
  async updateItem(item) {
    await this.sb.from('items').update({ data: item }).eq('id', item.id);
  }
  async setPresence(p) {
    this.cast('presence', p);
    // Live heartbeat goes over broadcast; the table only keeps the last known
    // location, so write it at most once a minute (or when going offline).
    if (!p.online || Date.now() - this.lastDb > 60000) {
      this.lastDb = Date.now();
      await this.sb.from('presence').upsert({ user_id: p.id, room_code: this.code, data: p, updated_at: new Date().toISOString() });
    }
  }
  typing(id) { this.cast('typing', { id }); }
  async setRoomField(k, v) {
    if (k === 'meetDate') await this.sb.from('rooms').update({ meet_date: v || null }).eq('code', this.code);
    this.cast('room', { k, v });
  }
}
