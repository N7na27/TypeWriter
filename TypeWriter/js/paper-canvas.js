// Draws printed items onto a canvas so they can hang from the 3D slot.
// Layout units are "paper px" (a receipt is 300 px wide); the canvas is drawn at 2×.
const PX = 2;
let grainCanvas = null;

export async function fontsReady() {
  await Promise.all(['15px "Courier Prime"', 'italic 15px "Courier Prime"', 'bold 15px "Courier Prime"', '500 11px "IBM Plex Mono"', '30px "Pinyon Script"']
    .map(f => document.fonts.load(f).catch(() => {})));
}

function grain(ctx) {
  if (!grainCanvas) {
    grainCanvas = document.createElement('canvas'); grainCanvas.width = grainCanvas.height = 128;
    const g = grainCanvas.getContext('2d'), d = g.createImageData(128, 128);
    for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 16; }
    g.putImageData(d, 0, 0);
  }
  return ctx.createPattern(grainCanvas, 'repeat');
}

const chars = runs => { const out = []; for (const [t, s, r] of runs || []) for (const c of t) out.push({ c, s: !!s, r: !!r }); return out; };

function wrap(chs, cols) {
  const lines = []; let para = [];
  const flush = () => {
    const tokens = []; let cur = [], sp = false;
    for (const ch of para) { if (ch.c === ' ') { cur.push(ch); sp = true; } else { if (sp) { tokens.push(cur); cur = []; sp = false; } cur.push(ch); } }
    if (cur.length) tokens.push(cur);
    let line = [];
    for (let tok of tokens) {
      const wl = tok.filter(c => c.c !== ' ').length;
      if (line.length && line.length + wl > cols) { lines.push(line); line = []; }
      while (tok.length > cols) { lines.push(tok.slice(0, cols)); tok = tok.slice(cols); }
      line = line.concat(tok);
    }
    lines.push(line); para = [];
  };
  for (const ch of chs) { if (ch.c === '\n') flush(); else para.push(ch); }
  flush();
  return lines;
}

function drawLine(ctx, line, x, y, cw, size) {
  line.forEach((ch, i) => {
    const px = x + i * cw;
    ctx.fillStyle = ch.r ? '#b3261e' : '#1f1e1c';
    ctx.fillText(ch.c, px, y);
    if (ch.s) { ctx.fillStyle = 'rgba(31,30,28,.8)'; ctx.fillRect(px - 0.5, y - size * 0.32, cw + 1, 1.6); }
  });
}

function meta(ctx, text, x, y, opts = {}) {
  ctx.font = `500 ${opts.size || 10.5}px "IBM Plex Mono"`;
  ctx.letterSpacing = '0.6px';
  ctx.fillStyle = opts.color || '#2c2b29';
  ctx.textAlign = opts.align || 'left';
  ctx.fillText(String(text).toUpperCase(), x, y);
  ctx.letterSpacing = '0px'; ctx.textAlign = 'left';
}
function dashed(ctx, x1, x2, y) {
  ctx.save(); ctx.strokeStyle = '#9b958b'; ctx.lineWidth = 1.4; ctx.setLineDash([4, 3]);
  ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke(); ctx.restore();
}
function canvasFor(w, h, bg) {
  const c = document.createElement('canvas'); c.width = Math.round(w * PX); c.height = Math.round(h * PX);
  const ctx = c.getContext('2d'); ctx.scale(PX, PX);
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = grain(ctx); ctx.fillRect(0, 0, w, h);
  ctx.textBaseline = 'alphabetic';
  return [c, ctx];
}
function bodyMetrics(size, width) {
  const m = document.createElement('canvas').getContext('2d');
  m.font = `${size}px "Courier Prime"`;
  const cw = m.measureText('M').width;
  return { cw, cols: Math.max(4, Math.floor(width / cw)) };
}

// info: { from, to, fromName, toName, sentT, date, arrT, dist, no, days, longDate }
export function drawPaper(item, info, mode, img) {
  if (mode === 'envelope' && item.kind === 'letter') return envelope(info);
  switch (item.kind) {
    case 'sticky': return sticky(item, info);
    case 'journal': return journal(item, info);
    case 'photo': return photo(item, info, img);
    default: return note(item, info);
  }
}

function note(item, info) {
  const W = 300, pad = 22, size = 15, lh = 22;
  const { cw, cols } = bodyMetrics(size, W - pad * 2);
  const lines = wrap(chars(item.runs), cols);
  const metas = [`from: ${info.from} → to: ${info.to}`, `${info.dist}no. ${info.no}`, `sent ${info.sentT} · ${info.date}`, `arrived ${info.arrT}`];
  const H = pad + metas.length * 17 + 26 + lines.length * lh + 26 + (info.days != null ? 17 : 0) + 22 + 18 + pad;
  const [c, ctx] = canvasFor(W, H, '#fbf9f4');
  let y = pad + 10;
  metas.forEach(m => { meta(ctx, m, pad, y); y += 17; });
  y += 2; dashed(ctx, pad, W - pad, y); y += 24;
  ctx.font = `${size}px "Courier Prime"`;
  lines.forEach(l => { drawLine(ctx, l, pad, y, cw, size); y += lh; });
  y += 2; dashed(ctx, pad, W - pad, y); y += 22;
  if (info.days != null) { meta(ctx, `days until next meet: ${info.days}`, W / 2, y, { align: 'center' }); y += 17; }
  ctx.font = '500 10px "IBM Plex Mono"'; ctx.letterSpacing = '1px'; ctx.fillStyle = '#2c2b29'; ctx.textAlign = 'right';
  ctx.fillText(`--${info.fromName}`, W - pad, y + 14); ctx.letterSpacing = '0px'; ctx.textAlign = 'left';
  return { canvas: c, w: W, h: H };
}

function sticky(item, info) {
  const W = 240, pad = 22, size = 18, lh = 24;
  const { cw, cols } = bodyMetrics(size, W - pad * 2);
  const lines = wrap(chars(item.runs), cols);
  const H = Math.max(240, pad + 6 + lines.length * lh + 40);
  const [c, ctx] = canvasFor(W, H, '#f2df92');
  ctx.font = `${size}px "Courier Prime"`;
  let y = pad + 16;
  lines.forEach(l => { drawLine(ctx, l, pad, y, cw, size); y += lh; });
  meta(ctx, `${info.fromName} · ${info.sentT} · ${info.from}`, pad, H - 16, { size: 9.5, color: '#6d5f30' });
  return { canvas: c, w: W, h: H };
}

function journal(item, info) {
  const W = 420, padL = 56, padR = 28, size = 15, lh = 22, top = 62;
  const { cw, cols } = bodyMetrics(size, W - padL - padR);
  const lines = wrap(chars(item.runs), cols);
  const H = Math.max(420, top + lines.length * lh + 30);
  const [c, ctx] = canvasFor(W, H, '#f6f3ec');
  ctx.fillStyle = '#d3dce6'; for (let y = top + 6; y < H; y += lh) ctx.fillRect(0, y, W, 1);
  ctx.fillStyle = 'rgba(200,70,70,.5)'; ctx.fillRect(40, 0, 1.5, H);
  meta(ctx, info.longDate, padL, 34, { color: '#3d4a5a' });
  meta(ctx, info.from, W - padR, 34, { color: '#3d4a5a', align: 'right' });
  ctx.font = `${size}px "Courier Prime"`;
  let y = top + 2;
  lines.forEach(l => { drawLine(ctx, l, padL, y, cw, size); y += lh; });
  return { canvas: c, w: W, h: H };
}

function photo(item, info, img) {
  const W = 220, pad = 14, iw = W - pad * 2;
  const ih = img ? Math.round((iw * img.height) / img.width) : 300;
  const capLines = item.caption ? 1 : 0;
  const H = pad + 14 + 8 + ih + 8 + capLines * 24 + 36 + pad;
  const [c, ctx] = canvasFor(W, H, '#f7f5f0');
  let y = pad + 10;
  meta(ctx, `photobooth · no. ${info.no}`, pad, y); y += 12;
  if (img) ctx.drawImage(img, pad, y, iw, ih); else { ctx.fillStyle = '#ccc'; ctx.fillRect(pad, y, iw, ih); }
  y += ih + 8;
  if (item.caption) { ctx.font = '14px "Courier Prime"'; ctx.fillStyle = '#1f1e1c'; ctx.fillText(item.caption.slice(0, 26), pad, y + 14); y += 24; }
  meta(ctx, `${info.from} → ${info.to}`, pad, y + 12); meta(ctx, `${info.sentT} · ${info.date}`, pad, y + 28);
  return { canvas: c, w: W, h: H };
}

function envelope(info) {
  const W = 300, H = 190;
  const [c, ctx] = canvasFor(W, H, '#ece2cd');
  const g = ctx.createLinearGradient(0, 0, 0, 110); g.addColorStop(0, '#e2d5ba'); g.addColorStop(1, '#d8caad');
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W, 0); ctx.lineTo(W / 2, 112); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.08)'; ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(W / 2, 100); ctx.lineTo(W, H); ctx.stroke();
  const sg = ctx.createRadialGradient(W / 2 - 6, 108, 2, W / 2, 114, 22); sg.addColorStop(0, '#c0503f'); sg.addColorStop(1, '#7e221e');
  ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(W / 2, 114, 20, 0, 7); ctx.fill();
  ctx.fillStyle = '#ebb8a6'; ctx.font = '26px "Pinyon Script"'; ctx.textAlign = 'center'; ctx.fillText((info.fromName || '·')[0], W / 2, 123);
  ctx.fillStyle = '#1f1e1c'; ctx.font = '16px "Courier Prime"'; ctx.fillText(`for ${info.toName}`, W / 2, 160);
  meta(ctx, info.to, W / 2, 176, { align: 'center', size: 9.5, color: '#6c624f' });
  meta(ctx, `${info.from} · ${info.date}`, W - 10, 14, { align: 'right', size: 8.5, color: '#8b7f68' });
  return { canvas: c, w: W, h: H };
}
