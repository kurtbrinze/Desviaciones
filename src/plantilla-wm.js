/* Llena el libro «Sugerido_de_ajuste_GT.xlsx» de Walmart sin tocar formatos, colores, tabla dinámica ni gráficas:
   se edita el XML de las hojas. Cada fila nueva copia los estilos de la primera fila de datos del modelo; los
   textos van como cadenas en línea; las fórmulas se escriben sin valor y Excel recalcula al abrir. La tabla
   dinámica de «Resumen» se actualiza sola al abrir (refreshOnLoad).
   data = { weeks:[5 etiquetas AAAASS], histWeeks:[13 etiquetas, LW13→LW1], tempWeeks:[5, mismas semanas del año pasado], tiposHist/tiposFut:['SEM NOR'|'SEM QUI'|'SEM FDM'], anioTemp, pos, neg, calc } */
(function (root) {
  'use strict';
  const COLS = (() => { const a = []; for (let i = 0; i < 26 * 4; i++) a.push(i < 26 ? String.fromCharCode(65 + i) : String.fromCharCode(64 + Math.floor(i / 26)) + String.fromCharCode(65 + (i % 26))); return a; })();
  const ci = (c) => COLS.indexOf(c);
  const xesc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const SHEET_OF = { 'CALCULO POSITIVO': null, 'CALCULO NEGATIVO': null, 'Plantilla CARGA': null, 'Resumen': null, 'LIFT NEGATIVO CARGA': null };

  async function rutas(zip) {
    const wb = await zip.file('xl/workbook.xml').async('string');
    const rels = await zip.file('xl/_rels/workbook.xml.rels').async('string');
    const out = {};
    for (const m of wb.matchAll(/<sheet [^>]*name="([^"]+)"[^>]*r:id="([^"]+)"/g)) {
      const rm = rels.match(new RegExp('<Relationship [^>]*Id="' + m[2] + '"[^>]*Target="([^"]+)"')) || rels.match(new RegExp('<Relationship [^>]*Target="([^"]+)"[^>]*Id="' + m[2] + '"'));
      if (rm) out[m[1].replace(/&amp;/g, '&')] = 'xl/' + rm[1].replace(/^\/?xl\//, '');
    }
    return out;
  }
  /* celda: v = número | texto | { f: 'fórmula' } | null (vacía con estilo) */
  function celda(ref, v, s) {
    const st = s != null ? ` s="${s}"` : '';
    if (v == null || v === '' || (typeof v === 'number' && !isFinite(v))) return `<c r="${ref}"${st}/>`;
    if (typeof v === 'object' && v.f) return `<c r="${ref}"${st}><f>${xesc(v.f)}</f></c>`;
    if (typeof v === 'number') return `<c r="${ref}"${st}><v>${v}</v></c>`;
    return `<c r="${ref}"${st} t="inlineStr"><is><t xml:space="preserve">${xesc(v)}</t></is></c>`;
  }
  function filas(xml) {
    const i = xml.indexOf('<sheetData'), j = xml.indexOf('</sheetData>');
    if (i < 0) return null;
    const ab = xml.indexOf('>', i) + 1;
    if (xml.slice(i, ab).endsWith('/>')) return { pre: xml.slice(0, i) + '<sheetData>', post: '</sheetData>' + xml.slice(ab), rows: [] };
    const cuerpo = xml.slice(ab, j);
    const rows = [...cuerpo.matchAll(/<row [^>]*?(?:\/>|>[\s\S]*?<\/row>)/g)].map((m) => ({ xml: m[0], n: +m[0].match(/ r="(\d+)"/)[1] }));
    return { pre: xml.slice(0, ab), post: xml.slice(j), rows };
  }
  const estilos = (rowXml) => { const o = {}; for (const m of rowXml.matchAll(/<c r="([A-Z]+)\d+"([^>]*?)\/?>/g)) { const s = (m[2].match(/ s="(\d+)"/) || [])[1]; if (s) o[m[1]] = s; } return o; };
  const atribFila = (rowXml) => (rowXml.match(/^<row ([^>]*?)\/?>/) || [, ''])[1].replace(/\s*r="\d+"/, '').replace(/\s*spans="[^"]*"/, '');
  /* Reemplaza celdas sueltas de una fila existente */
  function ponerEnFila(rowXml, n, celdas) {
    let x = rowXml;
    if (x.endsWith('/>')) x = x.slice(0, -2) + '></row>';
    const m = x.match(/^(<row [^>]*>)([\s\S]*)(<\/row>)$/); let cs = [...m[2].matchAll(/<c r="([A-Z]+)\d+"[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g)].map((q) => ({ c: q[1], xml: q[0] }));
    for (const [c, v] of Object.entries(celdas)) {
      const k = cs.findIndex((q) => q.c === c);
      const s = k >= 0 ? (cs[k].xml.match(/ s="(\d+)"/) || [])[1] : null;
      const nuevo = { c, xml: celda(c + n, v, s) };
      if (k >= 0) cs[k] = nuevo; else cs.push(nuevo);
    }
    cs.sort((a, b) => ci(a.c) - ci(b.c));
    return m[1] + cs.map((q) => q.xml).join('') + m[3];
  }
  /* Deja las filas < desde, cambia celdas de cabecera y escribe las filas nuevas con el estilo de la fila modelo */
  async function llenarHoja(zip, path, desde, nuevas, cab, ultimaCol) {
    let xml = await zip.file(path).async('string');
    const F = filas(xml);
    const modelo = F.rows.find((r) => r.n === desde) || F.rows.filter((r) => r.n >= desde)[0] || F.rows[F.rows.length - 1];
    const est = modelo ? estilos(modelo.xml) : {}, atr = modelo ? atribFila(modelo.xml) : '';
    const keep = F.rows.filter((r) => r.n < desde).map((r) => (cab && cab[r.n] ? { ...r, xml: ponerEnFila(r.xml, r.n, cab[r.n]) } : r));
    const hasta = ultimaCol ? ci(ultimaCol) : 0;
    const gen = nuevas.map((vals, k) => {
      const n = desde + k; let cs = '';
      const usadas = new Set([...Object.keys(vals), ...Object.keys(est)].filter((c) => ci(c) >= 0 && (!ultimaCol || ci(c) <= hasta)));
      [...usadas].sort((a, b) => ci(a) - ci(b)).forEach((c) => { cs += celda(c + n, vals[c] === undefined ? null : vals[c], est[c]); });
      return `<row r="${n}"${atr ? ' ' + atr : ''}>${cs}</row>`;
    });
    xml = F.pre + keep.map((r) => r.xml).join('') + gen.join('') + F.post;
    const last = Math.max(desde - 1 + nuevas.length, desde - 1);
    xml = xml.replace(/<dimension ref="([A-Z]+)(\d+):([A-Z]+)(\d+)"\/>/, (m0, a, b, c) => `<dimension ref="${a}${b}:${c}${Math.max(last, desde - 1)}"/>`);
    xml = xml.replace(/<autoFilter ref="([A-Z]+)(\d+):([A-Z]+)(\d+)"/, (m0, a, b, c) => `<autoFilter ref="${a}${b}:${c}${Math.max(last, +b + 1)}"`);
    zip.file(path, xml);
    return last;
  }

  async function llenar(JSZip, buf, data) {
    const zip = await JSZip.loadAsync(buf);
    const R = await rutas(zip);
    const W = data.weeks, wk = (w) => String(w % 100).padStart(2, '0');
    const nW = 5, L = (k) => COLS[k];
    /* ---- Plantilla CARGA (fila 1 cabecera, datos desde la 2) ---- */
    const pos = data.pos.map((p, k) => {
      const n = 2 + k, o = { A: p.res, B: p.cid, C: 'STORE', D: p.store, E: null, F: 'NUMBER', N: p.store, O: p.name, P: p.uxe, Q: p.costo };
      for (let i = 0; i < nW; i++) {
        const c = L(6 + i);
        o[c] = p.lifts[i] || 0;
        o[L(17 + i)] = { f: `+${c}${n}*$Q${n}` };
        o[L(22 + i)] = { f: `+${c}${n}/$P${n}` };
        o[L(27 + i)] = { f: `IF(${c}${n}>0.1,1,0)` };
      }
      o.L = { f: `SUM(G${n}:K${n})` }; o.M = { f: `+L${n}/P${n}` };
      return o;
    });
    const cab1 = {}; for (let i = 0; i < nW; i++) cab1[L(6 + i)] = W[i] ? 'Lift WK' + wk(W[i]) : '';
    const lastP = await llenarHoja(zip, R['Plantilla CARGA'], 2, pos, { 1: cab1 }, 'AF');
    /* ---- LIFT NEGATIVO CARGA (fila 2 cabecera, datos desde la 3) ---- */
    if (R['LIFT NEGATIVO CARGA']) {
      const neg = data.neg.map((p, k) => {
        const n = 3 + k, o = { A: p.cid, B: 'STORE', C: p.store, D: null, E: 'PERCENT', R: p.store, S: p.name, T: p.precioCaja };
        for (let i = 0; i < nW; i++) { o[L(5 + i)] = p.pct[i] || 0; o[L(10 + i)] = p.units[i] || 0; }
        o.P = { f: `SUM(K${n}:O${n})` }; o.Q = { f: `P${n}/${p.uxe || 1}` }; o.U = { f: `T${n}*Q${n}` };
        return o;
      });
      const cab2 = {}; for (let i = 0; i < nW; i++) cab2[L(5 + i)] = W[i] ? 'WK' + wk(W[i]) : '';
      await llenarHoja(zip, R['LIFT NEGATIVO CARGA'], 3, neg, { 2: cab2 }, 'U');
    }
    /* ---- CALCULO POSITIVO (filas 22-26 cabecera, datos desde la 27) ----
       P–T = TEMP: venta de las mismas 5 semanas del año pasado (data.tempWeeks); U–AG = últimas 13 semanas
       (data.histWeeks, LW13 → LW1). Los promedios por tipo de semana (NOR / QUI / FDM) usan las columnas
       que de verdad son de ese tipo (data.tiposHist). */
    let lastC = 26;
    if (R['CALCULO POSITIVO']) {
      const H = data.histWeeks || [], T = data.tempWeeks || [], TH = data.tiposHist || [], TF = data.tiposFut || [];
      const anioT = data.anioTemp || '';
      const colsTipo = (re) => TH.map((t, i) => (re.test(t || '') ? L(20 + i) : null)).filter(Boolean);
      const cNor = colsTipo(/NOR/), cQui = colsTipo(/QUI/), cPago = colsTipo(/QUI|FDM/);
      const prom = (cs, n) => (cs.length ? { f: `IFERROR(AVERAGE(${cs.map((c) => c + n).join(',')}),0)` } : null);
      const calc = data.calc.map((p, k) => {
        const n = 27 + k, o = { A: p.res, B: p.depto, C: p.categoria, D: p.formato, E: p.vndr9, F: p.vendor, G: p.item, H: p.cid, I: p.desc, J: p.store, K: p.name, L: p.tipo, M: p.whpk, N: p.aprov, O: null };
        for (let i = 0; i < 5; i++) o[L(15 + i)] = p.temp && p.temp[i] != null ? p.temp[i] : null;
        for (let i = 0; i < 13; i++) o[L(20 + i)] = p.hist[i] == null ? null : p.hist[i];
        Object.assign(o, { AH: null, AI: null, AJ: p.oh, AK: p.it, AL: p.iw, AM: p.oo, AN: p.doh, AO: p.fcstLW, AP: p.fcstTW });
        for (let i = 0; i < nW; i++) o[L(42 + i)] = p.fcst[i] == null ? null : p.fcst[i];
        Object.assign(o, {
          AV: prom(cNor, n), AW: prom(cQui, n), AX: prom(cPago, n),
          AY: { f: `IFERROR(AVERAGE(P${n}:T${n}),0)` }, AZ: { f: `IFERROR(AVERAGE(U${n}:AG${n}),0)` }, BA: { f: `MAX(U${n}:AG${n})` }, BB: { f: `BA${n}-AZ${n}` }, BC: { f: `IFERROR(BB${n}/M${n},0)` },
          BD: { f: `IFERROR(BA${n}/AZ${n},0)` }, BE: { f: `SUM(BG${n}:BK${n})` }, BF: { f: `IFERROR(BE${n}/M${n},0)` },
        });
        /* PROPUESTA LIFT = lo que propone Desviaciones (sobre el FCST); FCST FINAL = FCST + lift */
        for (let i = 0; i < nW; i++) { o[L(58 + i)] = p.lifts[i] || 0; o[L(63 + i)] = { f: `${L(58 + i)}${n}+${L(42 + i)}${n}` }; }
        return o;
      });
      const c23 = { A: anioT || null }, c24 = {}, c25 = {}, c26 = { AY: 'TEMP ' + anioT };
      for (let i = 0; i < 5; i++) { c24[L(15 + i)] = T[i] != null ? T[i] : null; c25[L(15 + i)] = 'TEMP ' + anioT; }
      for (let i = 0; i < 13; i++) { c24[L(20 + i)] = H[i] != null ? H[i] : null; c25[L(20 + i)] = TH[i] || null; }
      for (let i = 0; i < nW; i++) {
        c24[L(42 + i)] = W[i] != null ? W[i] : null; c24[L(58 + i)] = W[i] != null ? W[i] : null; c24[L(63 + i)] = W[i] != null ? W[i] : null;
        if (TF[i]) { c25[L(42 + i)] = TF[i]; c25[L(58 + i)] = TF[i]; c25[L(63 + i)] = TF[i]; }
      }
      lastC = await llenarHoja(zip, R['CALCULO POSITIVO'], 27, calc, { 23: c23, 24: c24, 25: c25, 26: c26 }, 'BP');
    }
    /* ---- CALCULO NEGATIVO: se quitan los datos de ejemplo ---- */
    if (R['CALCULO NEGATIVO']) await llenarHoja(zip, R['CALCULO NEGATIVO'], 27, [], null, null);
    /* ---- Resumen: etiquetas de semana del cuadro de abajo ---- */
    if (R['Resumen']) {
      let xml = await zip.file(R['Resumen']).async('string'); const F = filas(xml);
      F.rows = F.rows.map((r) => (r.n >= 22 && r.n <= 26 ? { ...r, xml: ponerEnFila(r.xml, r.n, { A: W[r.n - 22] ? 'LIFT WK ' + wk(W[r.n - 22]) : '' }) } : r));
      zip.file(R['Resumen'], F.pre + F.rows.map((r) => r.xml).join('') + F.post);
    }
    /* ---- tabla dinámica: rango nuevo y que se actualice al abrir ---- */
    for (const f of Object.keys(zip.files).filter((n) => /^xl\/pivotCache\/pivotCacheDefinition\d+\.xml$/.test(n))) {
      let x = await zip.file(f).async('string');
      x = x.replace(/(<worksheetSource [^>]*ref=")([A-Z]+\d+):([A-Z]+)\d+(")/, (m0, a, b, c, d) => `${a}${b}:${c}${Math.max(lastP, 2)}${d}`);
      if (!/refreshOnLoad=/.test(x)) x = x.replace(/<pivotCacheDefinition /, '<pivotCacheDefinition refreshOnLoad="1" ');
      zip.file(f, x);
    }
    /* ---- nombres de filtro, cálculo completo al abrir y sin calcChain ---- */
    let wb = await zip.file('xl/workbook.xml').async('string');
    wb = wb.replace(/('Plantilla CARGA'!\$A\$1:\$AF\$)\d+/, `$1${Math.max(lastP, 2)}`).replace(/('CALCULO POSITIVO'!\$A\$26:\$BP\$)\d+/, `$1${Math.max(lastC, 27)}`);
    wb = /<calcPr [^>]*fullCalcOnLoad/.test(wb) ? wb : wb.replace(/<calcPr /, '<calcPr fullCalcOnLoad="1" ');
    zip.file('xl/workbook.xml', wb);
    if (zip.file('xl/calcChain.xml')) {
      zip.remove('xl/calcChain.xml');
      zip.file('[Content_Types].xml', (await zip.file('[Content_Types].xml').async('string')).replace(/<Override [^>]*PartName="\/xl\/calcChain\.xml"[^>]*\/>/, ''));
      zip.file('xl/_rels/workbook.xml.rels', (await zip.file('xl/_rels/workbook.xml.rels').async('string')).replace(/<Relationship [^>]*Target="calcChain\.xml"[^>]*\/>/, ''));
    }
    return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  }
  const api = { llenar };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.PlantillaWM = api;
})(typeof window !== 'undefined' ? window : globalThis);
