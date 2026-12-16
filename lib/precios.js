/* Multiempresa · 16/12/2026 · Saca líneas de precio del texto de presupuestos y facturas de proveedores.
   Solo acepta una línea si se comprueba sola: cantidad × precio (− descuento) = importe (±0,6 %). Así no se inventa
   ningún precio: si no cuadra, la línea no entra. Misma lógica que herramientas/precios/extraer.py. */
(function (raiz) {
  const NUM = /(^|[^\w\/.\-])(\d{1,3}(?:\.\d{3})+(?:,\d{1,4})?|\d+(?:,\d{1,4})?|\d+\.\d{1,2})(?![\w\/])/g;
  const UDS = [['m2', /\bm\s?2\b|\bm²|\bmts?2\b|\bm\.?\s?cuadrad/], ['ml', /\bml\b|\bm\.?l\.?\b|\bmetros? lineal/],
    ['m3', /\bm\s?3\b|\bm³/], ['ud', /\bu(?:d|ds|n|nd|nid|nidad(?:es)?)\.?\b|\bpz[as]?\b|\bunits?\b/],
    ['pa', /\bp\.?\s?a\.?\b|\bpartida\b|\bglobal\b/], ['h', /\bh(?:oras?|rs?)?\b/], ['kg', /\bkg\b/],
    ['l', /\blitros?\b/], ['m', /\bm\b|\bmetros?\b/], ['día', /\bd[ií]as?\b|\bjornadas?\b/], ['mes', /\bmes(?:es)?\b/]];
  const RUIDO = /total|subtotal|base imponible|i\.?v\.?a|importe bruto|a pagar|vencimiento|cuenta|iban|tel[eé]?f|cif|nif|c\.?p\.?\b|pedido n|n[ºo°] (de )?(presupuesto|factura|cliente)|p[aá]g/i;
  const sinT = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  function num(s) { s = s.trim(); if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); else if (/^\d{1,3}(?:\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    const v = Number(s); return isNaN(v) ? null : v; }
  function numeros(ln) { const out = []; let m; NUM.lastIndex = 0; while ((m = NUM.exec(ln))) { const v = num(m[2]); if (v != null) out.push(v); } return out; }
  function tipo(d) { const s = sinT(d).replace(/ /g, ''); const su = s.includes('suministr') || s.includes('material');
    const ins = ['instalaci', 'montaje', 'colocaci', 'manodeobra', 'aplicaci', 'desmontaje', 'retirada', 'demolici'].some(w => s.includes(w));
    const tr = /transporte|portes?\b|subidadematerial/.test(s);
    const de = /desmontaje|retirada|demolici|levantado|desescombr/.test(s);
    return su && ins ? 'SI' : su ? 'S' : de && !/instalaci|colocaci|montajede/.test(s) ? 'D' : ins ? 'I' : tr ? 'T' : 'N'; }
  function unidad(t) { const s = sinT(t); for (const [u, rx] of UDS) if (rx.test(s)) return u; return ''; }
  function fecha(t) { const m = /\b([0-3]?\d)[\/.\-]([01]?\d)[\/.\-](20\d\d)\b/.exec(t || ''); return m ? `${m[3]}-${String(m[2]).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}` : ''; }
  function lineas(t) {
    const L = String(t || '').replace(/\f/g, '\n').split('\n').map(x => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
    const out = []; let ultimo = -1;
    L.forEach((ln, i) => {
      if (RUIDO.test(ln) && !/suministr|instalaci/i.test(ln)) return;
      const v = numeros(ln.replace(/€/g, ' ')); if (v.length < 3) return;
      let h = null;
      for (let a = 0; a < v.length && !h; a++) for (let b = a + 1; b < v.length && !h; b++) {
        const q = v[a], p = v[b]; if (q <= 0 || p <= 0 || q > 100000) continue;
        for (let c = b + 1; c < v.length && !h; c++) { const tt = v[c]; if (tt <= 0) continue;
          const dtos = [0].concat(v.slice(b + 1, c).filter(x => x > 0 && x < 100 && (Number.isInteger(x) || ln.includes('%'))));
          for (const d of dtos) if (Math.abs(q * p * (1 - d / 100) - tt) <= Math.max(0.02, 0.006 * tt)) { h = [q, p, d, tt]; break; } }
      }
      if (!h) return;
      let [q, p, d, tt] = h;
      if (p === 1 && q > 1 && Math.abs(q - tt) < 0.01) { q = 1; p = tt; }
      if (!Number.isInteger(q) && Number.isInteger(p) && p > q) [q, p] = [p, q];
      let desc = ln.replace(/€/g, ' '); NUM.lastIndex = 0; desc = desc.replace(NUM, '$1 ').replace(/\s+/g, ' ').replace(/^[\s%\-·.:]+|[\s%\-·.:]+$/g, '');
      const extra = []; let j = i - 1;
      while (desc.length + extra.join('').length < 60 && j > ultimo && j >= i - 6) { const pr = L[j]; if (numeros(pr).length >= 3 || RUIDO.test(pr)) break; extra.unshift(pr); j--; }
      const texto = (extra.join(' ') + ' ' + desc).trim().slice(0, 400);
      let u = unidad(ln) || unidad(ln.replace(/ /g, '')) || unidad(extra.slice(-2).join(' ')); if (q === 1 && !u) u = 'ud/pa';
      ultimo = i;
      out.push({desc: texto, ud: u, cant: q, precio: p, dto: d, neto: Math.round(p * (1 - d / 100) * 10000) / 10000, importe: tt, tipo: tipo(texto)});
    });
    return out;
  }
  const api = {lineas, fecha, tipo, sinT};
  if (typeof module !== 'undefined') module.exports = api; else raiz.Precios = api;
})(this);
