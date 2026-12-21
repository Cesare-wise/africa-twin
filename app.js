// App Africa Twin - versione "solo telefono": dati, foto e PDF restano nella memoria del telefono (IndexedDB)
const $ = s => document.querySelector(s);
let S = null;            // dati
let tab = 'home';
const filtroMete = { testo: '', stato: 'tutte', cat: 'Tutte' };
let filtroMan = '';
let aperta = null;
const URLS = {};         // id file -> indirizzo locale

// ---------- utilità ----------
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// numeri all'italiana con il punto delle migliaia sempre presente (es. 4.168,57)
function numIt(n, dec = 0) {
  const neg = n < 0, [i, d] = Math.abs(Number(n)).toFixed(dec).split('.');
  return (neg ? '−' : '') + i.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (d ? ',' + d : '');
}
const euro = n => n === null || n === undefined || n === '' ? '' : numIt(n, 2) + ' €';
const kmF = n => n === null || n === undefined || n === '' ? '' : numIt(n) + ' km';
const dataF = d => d ? new Date(d + 'T12:00').toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '';
const oggi = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const giorniA = d => d ? Math.round((new Date(d + 'T12:00') - new Date(oggi() + 'T12:00')) / 864e5) : null;
const fileUrl = id => URLS[id] || '';
function avviso(t) { const a = $('#avviso'); a.textContent = t; a.classList.add('su'); clearTimeout(a._t); a._t = setTimeout(() => a.classList.remove('su'), 2500); }

// ---------- archivio nel telefono ----------
let IDB;
function apriIDB() {
  return new Promise((ok, ko) => {
    const r = indexedDB.open('africatwin', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('file'); };
    r.onsuccess = () => { IDB = r.result; ok(); }; r.onerror = () => ko(r.error);
  });
}
function idb(store, modo, fn) {
  return new Promise((ok, ko) => {
    const tx = IDB.transaction(store, modo); const req = fn(tx.objectStore(store));
    tx.oncomplete = () => ok(req && req.result); tx.onerror = () => ko(tx.error);
  });
}
const salvaDb = () => idb('kv', 'readwrite', s => s.put(S, 'db'));
async function caricaUrlFile() {
  const chiavi = await idb('file', 'readonly', s => s.getAllKeys());
  for (const k of chiavi) if (!URLS[k]) { const f = await idb('file', 'readonly', s => s.get(k)); URLS[k] = URL.createObjectURL(f.blob); }
}
function usati() {
  const u = new Set(); if (S.moto.foto) u.add(S.moto.foto);
  Object.values(S.documenti).forEach(d => d && d.file && u.add(d.file));
  S.mete.forEach(m => m.foto.forEach(f => u.add(f)));
  S.manutenzioni.forEach(m => (m.allegati || []).forEach(a => u.add(a.file)));
  (S.equip || []).forEach(e => (e.foto || []).forEach(f => u.add(f)));
  return u;
}
async function pulisciFile() {
  const u = usati(); const chiavi = await idb('file', 'readonly', s => s.getAllKeys());
  for (const k of chiavi) if (!u.has(k)) { await idb('file', 'readwrite', s => s.delete(k)); if (URLS[k]) { URL.revokeObjectURL(URLS[k]); delete URLS[k]; } }
}
const nuovoId = () => { S.prossimoId = (S.prossimoId || 1000) + 1; return S.prossimoId; };
const txt = (v, n = 500) => String(v ?? '').slice(0, n).trim();
const num = v => (v === '' || v === null || v === undefined || isNaN(Number(v))) ? null : Number(v);
const dataOk = v => /^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v : '';
function pulisciMan(b) {
  return { titolo: txt(b.titolo, 150) || 'Manutenzione', data: dataOk(b.data), km: num(b.km), luogo: txt(b.luogo, 150), costo: num(b.costo), note: txt(b.note, 3000),
    ricambi: (b.ricambi || []).map(r => ({ codice: txt(r.codice), descrizione: txt(r.descrizione), qta: num(r.qta), prezzo: num(r.prezzo), presso: txt(r.presso) })).filter(r => r.descrizione || r.codice),
    allegati: (b.allegati || []).map(a => ({ file: a.file, nome: a.nome })) };
}
function pulisciEquip(b, vecchio = {}) {
  const o = {};
  ['nome', 'categoria', 'chi', 'fornitore', 'taglia', 'seriale', 'note'].forEach(k => { if (k in b) o[k] = txt(b[k], k === 'note' ? 3000 : 150); });
  ['dataAcquisto', 'ultimaRevisione', 'scadenza'].forEach(k => { if (k in b) o[k] = dataOk(b[k]); });
  if ('prezzo' in b) o.prezzo = num(b.prezzo);
  if ('foto' in b) o.foto = b.foto;
  if ('nome' in o && !o.nome) o.nome = vecchio.nome || 'Senza nome';
  return o;
}
// elenco equipaggiamento preso dal foglio 'Africa twin' del file Excel: viene inserito da solo la prima volta
const EQUIP_INIZIALE = [{"id": 2001, "nome": "Airbag Motoairbag V4", "categoria": "Airbag", "chi": "Cesare", "fornitore": "GR Moto", "prezzo": 675, "dataAcquisto": "", "taglia": "", "seriale": "9000054464064", "ultimaRevisione": "", "scadenza": "", "note": "Preso nel 2023. Scade/revisione nel 2027: arriverà una e-mail di avviso, poi va riportato in sede per il controllo. INSERISCI la data esatta di scadenza.", "foto": []}, {"id": 2002, "nome": "Casco Shoei GT-Air 2 Emblem TC-1 tg S", "categoria": "Caschi", "chi": "Cesare", "fornitore": "Casco Bene S.r.l.", "prezzo": 550, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "Preso nel 2022, scade nel 2027 (inserisci la data esatta).", "foto": []}, {"id": 2003, "nome": "Casco LS2 MX436 nero tg M", "categoria": "Caschi", "chi": "Cesare", "fornitore": "47 Biker Store", "prezzo": 120, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "Preso nel 2021, scaduto nel 2026.", "foto": []}, {"id": 2004, "nome": "Casco LS2 MX436 bianco tg S", "categoria": "Caschi", "chi": "Sabry", "fornitore": "47 Biker Store", "prezzo": 120, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "Preso nel 2021, scaduto nel 2026.", "foto": []}, {"id": 2005, "nome": "Casco modulare Befast Thank tg M", "categoria": "Caschi", "chi": "Sabry", "fornitore": "Motoabbigliamento", "prezzo": 139, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}, {"id": 2006, "nome": "Giacca Dainese", "categoria": "Giacche", "chi": "Cesare", "fornitore": "47 Biker Store", "prezzo": 200, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}, {"id": 2007, "nome": "Giacca Speedy", "categoria": "Giacche", "chi": "Sabry", "fornitore": "47 Biker Store", "prezzo": 200, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}, {"id": 2008, "nome": "Giacca invernale Tucano Urbano J-Zero", "categoria": "Giacche", "chi": "Cesare", "fornitore": "GR Moto", "prezzo": 300, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "Scontata da 599 a 300 € (promo 50%).", "foto": []}, {"id": 2009, "nome": "Giacca estiva Acerbis uomo tg L", "categoria": "Giacche", "chi": "Cesare", "fornitore": "GR Moto", "prezzo": 89, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}, {"id": 2010, "nome": "Giacca estiva Acerbis donna tg L", "categoria": "Giacche", "chi": "Sabry", "fornitore": "GR Moto", "prezzo": 89, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}, {"id": 2011, "nome": "Pantaloni moto Dainese Amsterdam", "categoria": "Pantaloni", "chi": "Cesare", "fornitore": "Motoabbigliamento", "prezzo": 171.53, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "Scontati 5% + altri 5% con tessera.", "foto": []}, {"id": 2012, "nome": "Pantaloni denim Dainese tg 48", "categoria": "Pantaloni", "chi": "Cesare", "fornitore": "Dainese Outlet", "prezzo": 175, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}, {"id": 2013, "nome": "Guanti Dainese invernali", "categoria": "Guanti", "chi": "Cesare", "fornitore": "47 Biker Store", "prezzo": 45, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}, {"id": 2014, "nome": "Guanti Tucano Urbano estivi", "categoria": "Guanti", "chi": "Cesare", "fornitore": "47 Biker Store", "prezzo": 35, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}, {"id": 2015, "nome": "Guanti Tucano Urbano estivi", "categoria": "Guanti", "chi": "Sabry", "fornitore": "47 Biker Store", "prezzo": 35, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}, {"id": 2016, "nome": "Guanti riscaldati Macna Foton", "categoria": "Guanti", "chi": "Cesare", "fornitore": "Motoabbigliamento", "prezzo": 182.05, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "Listino 196,90 €: sconto 5% (−9,85) e punti tessera (−5).", "foto": []}, {"id": 2017, "nome": "Guanti Knox Handroid MK4 neri tg L", "categoria": "Guanti", "chi": "Cesare", "fornitore": "I Casque", "prezzo": 237.99, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "Pagati in 3 rate a tasso 0, 40 € in meno rispetto al solito.", "foto": []}, {"id": 2018, "nome": "Sottoguanti invernali Tucano Urbano", "categoria": "Guanti", "chi": "Cesare", "fornitore": "GR Moto", "prezzo": 13, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}, {"id": 2019, "nome": "Stivali Highway 1 Chopper", "categoria": "Stivali", "chi": "Cesare", "fornitore": "La Casa del Motociclista", "prezzo": 120, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}, {"id": 2020, "nome": "Paraschiena Dainese", "categoria": "Protezioni", "chi": "Cesare", "fornitore": "47 Biker Store", "prezzo": 70, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}, {"id": 2021, "nome": "Paraschiena Speedy", "categoria": "Protezioni", "chi": "Sabry", "fornitore": "47 Biker Store", "prezzo": 70, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}, {"id": 2022, "nome": "Paraschiena L2 per Acerbis (2 pezzi)", "categoria": "Protezioni", "chi": "Cesare", "fornitore": "GR Moto", "prezzo": 60, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}, {"id": 2023, "nome": "Fascia lombare Dainese tg L (2 pezzi, 35 € cad.)", "categoria": "Protezioni", "chi": "Cesare", "fornitore": "Dainese Outlet", "prezzo": 70, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}, {"id": 2024, "nome": "Kit antipioggia Tucano Urbano tg L", "categoria": "Altro abbigliamento", "chi": "Cesare", "fornitore": "GR Moto", "prezzo": 45, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}, {"id": 2025, "nome": "Kit antipioggia Tucano Urbano tg M", "categoria": "Altro abbigliamento", "chi": "Sabry", "fornitore": "GR Moto", "prezzo": 45, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}, {"id": 2026, "nome": "Intimo tecnico Sixs Warm CU Blazefit maglia", "categoria": "Altro abbigliamento", "chi": "Cesare", "fornitore": "", "prezzo": 60, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "Scontato 10%.", "foto": []}, {"id": 2027, "nome": "Intimo tecnico Sixs Warm CU Blazefit pantaloni", "categoria": "Altro abbigliamento", "chi": "Cesare", "fornitore": "", "prezzo": 54, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "Scontato 10%.", "foto": []}, {"id": 2028, "nome": "Gilet Network Tucano Urbano", "categoria": "Altro abbigliamento", "chi": "Cesare", "fornitore": "4.5 Biker Store", "prezzo": 80, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}, {"id": 2029, "nome": "Sottocasco estivo IXS", "categoria": "Altro abbigliamento", "chi": "Cesare", "fornitore": "GR Moto", "prezzo": 19, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}, {"id": 2030, "nome": "Sottocasco Acerbis", "categoria": "Altro abbigliamento", "chi": "Cesare", "fornitore": "Casco Bene S.r.l.", "prezzo": 19, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}, {"id": 2031, "nome": "T-shirt Africa Twin Project tg L", "categoria": "Altro abbigliamento", "chi": "Cesare", "fornitore": "Africa Twin Project", "prezzo": 25, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}, {"id": 2032, "nome": "T-shirt Africa Twin Project tg XL", "categoria": "Altro abbigliamento", "chi": "Cesare", "fornitore": "Africa Twin Project", "prezzo": 25, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}, {"id": 2033, "nome": "Cuscino sella passeggero Tucano Urbano", "categoria": "Altro abbigliamento", "chi": "Cesare", "fornitore": "47 Biker Store", "prezzo": 30, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}, {"id": 2034, "nome": "Interfono dedicato Sena SRL2", "categoria": "Interfono e elettronica", "chi": "Cesare", "fornitore": "Casco Bene S.r.l.", "prezzo": 250, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}, {"id": 2035, "nome": "Cavi per collegamento diretto guanti", "categoria": "Interfono e elettronica", "chi": "Cesare", "fornitore": "Casco Bene S.r.l.", "prezzo": 20, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}, {"id": 2036, "nome": "Insta360 GO 2 64 GB", "categoria": "Interfono e elettronica", "chi": "Cesare", "fornitore": "Amazon", "prezzo": 349.99, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}, {"id": 2037, "nome": "Action cam Apeman H77", "categoria": "Interfono e elettronica", "chi": "Cesare", "fornitore": "Amazon", "prezzo": 39, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}, {"id": 2038, "nome": "SanDisk 64 GB", "categoria": "Interfono e elettronica", "chi": "Cesare", "fornitore": "Amazon", "prezzo": 20, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}, {"id": 2039, "nome": "Supporto cellulare", "categoria": "Interfono e elettronica", "chi": "Cesare", "fornitore": "Motoabbigliamento", "prezzo": 39, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}, {"id": 2040, "nome": "Adesivi ruote", "categoria": "Accessori moto", "chi": "Cesare", "fornitore": "Capello Moto", "prezzo": 79, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}, {"id": 2041, "nome": "Cavalletto centrale", "categoria": "Accessori moto", "chi": "Cesare", "fornitore": "Capello Moto", "prezzo": 0, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "Compreso nell'acquisto della moto.", "foto": []}, {"id": 2042, "nome": "Pack Urban", "categoria": "Accessori moto", "chi": "Cesare", "fornitore": "Capello Moto", "prezzo": 0, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "Compreso nell'acquisto della moto.", "foto": []}, {"id": 2043, "nome": "Paramotore basso", "categoria": "Accessori moto", "chi": "Cesare", "fornitore": "Capello Moto", "prezzo": 260, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}, {"id": 2044, "nome": "Kit bloccadisco + catena", "categoria": "Accessori moto", "chi": "Cesare", "fornitore": "GR Moto", "prezzo": 90, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}, {"id": 2045, "nome": "Rete multiuso", "categoria": "Accessori moto", "chi": "Cesare", "fornitore": "Motoabbigliamento", "prezzo": 4.9, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}, {"id": 2046, "nome": "Paramani Barkbusters neri", "categoria": "Accessori moto", "chi": "Cesare", "fornitore": "Bikerfactory", "prezzo": 124.4, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "139,40 € spedizione compresa, meno 15 € di sconto.", "foto": []}, {"id": 2047, "nome": "Portachiavi Dainese", "categoria": "Accessori moto", "chi": "Cesare", "fornitore": "Amazon", "prezzo": 9, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}, {"id": 2048, "nome": "Borsa sella 15 L", "categoria": "Accessori moto", "chi": "Cesare", "fornitore": "Amazon", "prezzo": 20, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}, {"id": 2049, "nome": "Borse originali Honda", "categoria": "Accessori moto", "chi": "Cesare", "fornitore": "Capello Moto", "prezzo": 100, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}, {"id": 2050, "nome": "Valigie laterali No Frame Honda", "categoria": "Accessori moto", "chi": "Cesare", "fornitore": "Capello Moto", "prezzo": 1000, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}, {"id": 2051, "nome": "Borsa SW-Motech Micro", "categoria": "Accessori moto", "chi": "Cesare", "fornitore": "Bikerfactory", "prezzo": 95, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}, {"id": 2052, "nome": "Anello per borsa", "categoria": "Accessori moto", "chi": "Cesare", "fornitore": "Bikerfactory", "prezzo": 30, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "Spedizione compresa (+ 11,40 € spedizione Bartolini).", "foto": []}, {"id": 2053, "nome": "Estensione cavalletto laterale", "categoria": "Accessori moto", "chi": "Cesare", "fornitore": "Amazon", "prezzo": 29.99, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}, {"id": 2054, "nome": "Arexons 8473 gonfia e ripara", "categoria": "Accessori moto", "chi": "Cesare", "fornitore": "Amazon", "prezzo": 6.35, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}, {"id": 2055, "nome": "Camera d'aria Michelin anteriore", "categoria": "Accessori moto", "chi": "Cesare", "fornitore": "Bolla Pneumatici", "prezzo": 17, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}, {"id": 2056, "nome": "Camera d'aria Michelin posteriore", "categoria": "Accessori moto", "chi": "Cesare", "fornitore": "Bolla Pneumatici", "prezzo": 15, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}, {"id": 2057, "nome": "Cupolino intermedio fumé WRS", "categoria": "Accessori moto", "chi": "Cesare", "fornitore": "WRS", "prezzo": 88.08, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "+ 5 € di spedizione, arrivato in 2 giorni con Bartolini.", "foto": []}, {"id": 2058, "nome": "Faretti Interphone LED", "categoria": "Accessori moto", "chi": "Cesare", "fornitore": "GR Moto", "prezzo": 150, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "Rimontati sulle barre paramotore con collegamento diretto alla batteria (06/05/2023).", "foto": []}, {"id": 2059, "nome": "Custodia impermeabile cartine SW-Motech", "categoria": "Accessori moto", "chi": "Cesare", "fornitore": "Bikerfactory", "prezzo": 26.4, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "30 € − 15% di sconto + 11,40 € di spedizione.", "foto": []}, {"id": 2060, "nome": "Arexons cromature brillanti", "categoria": "Accessori moto", "chi": "Cesare", "fornitore": "Amazon", "prezzo": 9.3, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}, {"id": 2061, "nome": "Ipone kit manutenzione catena", "categoria": "Accessori moto", "chi": "Cesare", "fornitore": "Amazon", "prezzo": 29.9, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}, {"id": 2062, "nome": "Borsa posteriore Africa Twin", "categoria": "Accessori moto", "chi": "Cesare", "fornitore": "Andrea Bontà", "prezzo": 95, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}, {"id": 2063, "nome": "Kit primo soccorso DIN 13167", "categoria": "Accessori moto", "chi": "Cesare", "fornitore": "Amazon", "prezzo": 6.69, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}, {"id": 2064, "nome": "Borsa tattica primo soccorso", "categoria": "Accessori moto", "chi": "Cesare", "fornitore": "Amazon", "prezzo": 13.99, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}, {"id": 2065, "nome": "Presa 12 V originale Honda", "categoria": "Accessori moto", "chi": "Cesare", "fornitore": "Capello Moto", "prezzo": 28, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}, {"id": 2066, "nome": "Bauletto originale Honda 58 L", "categoria": "Accessori moto", "chi": "Cesare", "fornitore": "Capello Moto", "prezzo": 550, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}, {"id": 2067, "nome": "Borsone 40 L Givi EA115GR", "categoria": "Accessori moto", "chi": "Cesare", "fornitore": "4.7 Biker Store", "prezzo": 80, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}, {"id": 2068, "nome": "Sella Comfort AT", "categoria": "Accessori moto", "chi": "Cesare", "fornitore": "Giorgio Pisano", "prezzo": 280, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}, {"id": 2069, "nome": "Barre paramotore e carena basse", "categoria": "Accessori moto", "chi": "Cesare", "fornitore": "Outback Motortech", "prezzo": 460, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}, {"id": 2070, "nome": "Borse paracarena Lomo", "categoria": "Accessori moto", "chi": "Cesare", "fornitore": "Amazon", "prezzo": 80, "dataAcquisto": "", "taglia": "", "seriale": "", "ultimaRevisione": "", "scadenza": "", "note": "", "foto": []}];
function migra() {
  S.equip = S.equip || [];
  if (!S.equipPrecaricato) {
    const presenti = new Set(S.equip.map(e => e.id));
    EQUIP_INIZIALE.forEach(e => { if (!presenti.has(e.id)) S.equip.push({ ...e, foto: [] }); });
    S.equipPrecaricato = true; salvaDb();
  }
  if ((S.prossimoId || 0) < 3000) S.prossimoId = 3000;
}
function aggiornaKm(km, giorno, nota) {
  if (km && km > S.kmStorico.reduce((m, k) => Math.max(m, k.km), 0)) S.kmStorico.push({ data: giorno || oggi(), km, nota });
}
// stessa interfaccia della versione online, ma tutto avviene nel telefono
async function chiama(metodo, url, b = {}) {
  const u = new URL(url, 'http://x'), p = u.pathname; let mm, r = { ok: true };
  if (p === '/api/moto') {
    ['modello', 'colore', 'targa', 'telaio', 'compagnia', 'prossimaDescr'].forEach(c => { if (c in b) S.moto[c] = txt(b[c], 120); });
    ['immatricolazione', 'acquisto', 'scadBollo', 'scadAssicurazione', 'scadRevisione', 'prossimaData'].forEach(c => { if (c in b) S.moto[c] = dataOk(b[c]); });
    ['prezzo', 'cilindrata', 'prossimaKm'].forEach(c => { if (c in b) S.moto[c] = num(b[c]); });
    if ('foto' in b) S.moto.foto = b.foto;
  } else if (p === '/api/km' && metodo === 'POST') {
    const km = num(b.km); if (!km || km < 0) throw new Error('Km non validi');
    S.kmStorico.push({ data: dataOk(b.data) || oggi(), km, nota: txt(b.nota, 150) }); S.kmStorico.sort((a, c) => a.km - c.km);
  } else if (p === '/api/km' && metodo === 'DELETE') {
    const i = Number(u.searchParams.get('i')); if (S.kmStorico.length > 1) S.kmStorico.splice(i, 1);
  } else if ((mm = p.match(/^\/api\/documento\/(\w+)$/))) {
    S.documenti[mm[1]] = b.file ? { file: b.file, nome: b.nome, caricato: oggi() } : null;
  } else if (p === '/api/mete') {
    r = { id: nuovoId(), nome: txt(b.nome, 150), categoria: b.categoria, altezza: num(b.altezza), fatto: !!b.fatto, data: dataOk(b.data), note: txt(b.note, 2000), foto: [] };
    S.mete.push(r);
  } else if ((mm = p.match(/^\/api\/mete\/(\d+)$/))) {
    const x = S.mete.find(z => z.id === Number(mm[1]));
    if (metodo === 'DELETE') S.mete = S.mete.filter(z => z !== x);
    else {
      if ('nome' in b) x.nome = txt(b.nome, 150) || x.nome; if ('categoria' in b) x.categoria = b.categoria;
      if ('altezza' in b) x.altezza = num(b.altezza); if ('fatto' in b) x.fatto = !!b.fatto;
      if ('data' in b) x.data = dataOk(b.data); if ('note' in b) x.note = txt(b.note, 2000); if ('foto' in b) x.foto = b.foto;
      r = x;
    }
  } else if (p === '/api/equip') {
    r = { id: nuovoId(), foto: [], ...pulisciEquip(b) }; S.equip.push(r);
  } else if ((mm = p.match(/^\/api\/equip\/(\d+)$/))) {
    const i = S.equip.findIndex(z => z.id === Number(mm[1]));
    if (metodo === 'DELETE') S.equip.splice(i, 1);
    else { r = S.equip[i] = { ...S.equip[i], ...pulisciEquip(b, S.equip[i]) }; }
  } else if (p === '/api/manutenzioni') {
    r = { id: nuovoId(), ...pulisciMan(b) }; S.manutenzioni.push(r); aggiornaKm(r.km, r.data, r.titolo);
  } else if ((mm = p.match(/^\/api\/manutenzioni\/(\d+)$/))) {
    const i = S.manutenzioni.findIndex(z => z.id === Number(mm[1]));
    if (metodo === 'DELETE') S.manutenzioni.splice(i, 1);
    else { r = S.manutenzioni[i] = { id: S.manutenzioni[i].id, ...pulisciMan(b) }; aggiornaKm(r.km, r.data, r.titolo); }
  }
  S.modifiche = (S.modifiche || 0) + 1;
  await salvaDb(); await pulisciFile(); aggiornaBarraCopia();
  return r;
}
async function ricarica() { disegna(); }

// scelta file e caricamento (le foto vengono ridotte per risparmiare spazio)
function scegliFile(accept, multiplo = false) {
  return new Promise(ok => {
    const i = $('#fileInput'); i.value = ''; i.accept = accept; i.multiple = multiplo;
    i.onchange = () => ok([...i.files]); i.click();
  });
}
function riduci(file, max = 1600) {
  return new Promise(ok => {
    if (!file.type.startsWith('image/')) return ok(file);
    const img = new Image(); const u = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
      c.toBlob(b => ok(b ? new File([b], (file.name || 'foto').replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : file), 'image/jpeg', 0.82);
    };
    img.onerror = () => ok(file); img.src = u;
  });
}
async function carica(file) {
  file = await riduci(file);
  let tipo = file.type || (/\.pdf$/i.test(file.name) ? 'application/pdf' : 'application/octet-stream');
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const blob = new Blob([file], { type: tipo });
  await idb('file', 'readwrite', s => s.put({ blob, tipo, nome: file.name || 'file' }, id));
  URLS[id] = URL.createObjectURL(blob);
  return { id, nome: file.name || 'file' };
}
// apre un PDF o una foto salvati nel telefono
window.apriFile = async id => {
  const f = await idb('file', 'readonly', s => s.get(id)); if (!f) return avviso('File non trovato');
  if (f.tipo.startsWith('image/')) return visore(URLS[id]);
  const file = new File([f.blob], f.nome, { type: f.tipo });
  if (navigator.canShare && navigator.canShare({ files: [file] }) && /Android|iPhone|iPad/i.test(navigator.userAgent)) {
    try { await navigator.share({ files: [file], title: f.nome }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URLS[id]; a.target = '_blank'; a.download = /iPhone|iPad/i.test(navigator.userAgent) ? '' : f.nome; a.click();
};

// ---------- foglio (finestra dal basso) ----------
function apriFoglio(titolo, html) { $('#foglioTitolo').textContent = titolo; $('#foglioCorpo').innerHTML = html; $('#foglio').classList.remove('nascosto'); $('.foglio-box').scrollTop = 0; }
function chiudiFoglio() { $('#foglio').classList.add('nascosto'); }
$('#foglioChiudi').onclick = chiudiFoglio;
$('#foglio').onclick = e => { if (e.target.id === 'foglio') chiudiFoglio(); };
function visore(src) {
  const d = document.createElement('div'); d.className = 'visore';
  d.innerHTML = `<img src="${src}"><button>✕</button>`; d.onclick = () => d.remove(); document.body.appendChild(d);
}

// ---------- avvio ----------
async function avvio() {
  await apriIDB();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
  S = await idb('kv', 'readonly', s => s.get('db'));
  if (S) { migra(); await caricaUrlFile(); return mostraApp(); }
  $('#login').classList.remove('nascosto');
}
$('#btnImportaIniziali').onclick = () => importa(true);
$('#btnVuota').onclick = async () => {
  S = { moto: { modello: 'Honda Africa Twin', colore: '', targa: '', telaio: '', immatricolazione: '', acquisto: '', prezzo: null, cilindrata: 1100, scadBollo: '', scadAssicurazione: '', compagnia: '', scadRevisione: '', prossimaDescr: '', prossimaData: '', prossimaKm: null, foto: null },
    kmStorico: [{ data: oggi(), km: 0, nota: '' }], documenti: { libretto: null, assicurazione: null }, mete: [], manutenzioni: [], durate: [], prossimoId: 1000 };
  await salvaDb(); mostraApp();
};
function mostraApp() {
  $('#login').classList.add('nascosto'); $('#app').classList.remove('nascosto'); disegna(); aggiornaBarraCopia();
  if (location.search.includes('salva=1')) { history.replaceState(null, '', location.pathname); if (S.modifiche) apriFoglio('Salva la copia', `<p>Hai <b>${S.modifiche}</b> modifiche non salvate.</p><button class="btn primario pieno" onclick="chiudiFoglio();esporta()">💾 Salva su OneDrive</button>`); }
}

// importa: dati iniziali (dal file Excel) oppure una copia di sicurezza completa
async function importa(iniziale) {
  const [f] = await scegliFile('.json,.txt,application/json,text/plain'); if (!f) return;
  try {
    const j = JSON.parse(await f.text());
    const dati = j.dati || j;
    if (!dati.moto || !dati.mete || !dati.manutenzioni) throw new Error('File non valido');
    if (!iniziale && !confirm('Sostituire TUTTI i dati attuali con quelli della copia di sicurezza?')) return;
    avviso('Importazione in corso…');
    await idb('file', 'readwrite', s => s.clear()); Object.keys(URLS).forEach(k => { URL.revokeObjectURL(URLS[k]); delete URLS[k]; });
    for (const [id, x] of Object.entries(j.file || {})) {
      const blob = await (await fetch(x.data)).blob();
      await idb('file', 'readwrite', s => s.put({ blob, tipo: x.tipo, nome: x.nome }, id));
    }
    dati.prossimoId = dati.prossimoId || 1000; dati.documenti = dati.documenti || { libretto: null, assicurazione: null }; dati.durate = dati.durate || [];
    S = dati; migra();
    S = dati; await salvaDb(); await caricaUrlFile(); chiudiFoglio(); mostraApp(); avviso('Dati importati');
  } catch (e) { avviso('Impossibile importare: ' + e.message); }
}
window.importa = importa;
async function preparaCopia() {
  const file = {};
  const chiavi = await idb('file', 'readonly', s => s.getAllKeys());
  for (const k of chiavi) {
    const f = await idb('file', 'readonly', s => s.get(k));
    const data = await new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(f.blob); });
    file[k] = { tipo: f.tipo, nome: f.nome, data };
  }
  const ora = new Date(), nome = `AfricaTwin_backup_${oggi()}_${String(ora.getHours()).padStart(2, '0')}${String(ora.getMinutes()).padStart(2, '0')}.txt`;
  const dati = { ...S, modifiche: 0 };
  return new File([JSON.stringify({ versione: 1, creato: ora.toISOString(), dati, file })], nome, { type: 'text/plain' });
}
async function copiaSalvata(msg) { S.ultimoBackup = oggi(); S.modifiche = 0; copiaPronta = null; await salvaDb(); aggiornaBarraCopia(); avviso(msg || '✓ Copia salvata'); }
// copia preparata in anticipo dopo ogni modifica, così al tocco l'elenco di condivisione si apre subito
let copiaPronta = null, copiaVer = -1, timerCopia = null;
function preparaInAnticipo() {
  clearTimeout(timerCopia);
  timerCopia = setTimeout(async () => { const v = S.modifiche; const f = await preparaCopia(); if (S.modifiche === v) { copiaPronta = f; copiaVer = v; } }, 800);
}
function scaricaCopia(fl) { const a = document.createElement('a'); a.href = URL.createObjectURL(fl); a.download = fl.name; document.body.appendChild(a); a.click(); a.remove(); }
// "Salva su OneDrive": apre la condivisione del telefono, dove scegli OneDrive (o Drive)
async function esporta() {
  const pronta = copiaPronta && copiaVer === S.modifiche;
  const fl = pronta ? copiaPronta : (avviso('Preparo la copia…'), await preparaCopia());
  const puoCondividere = navigator.canShare && navigator.canShare({ files: [fl] }) && /Android|iPhone|iPad/i.test(navigator.userAgent);
  if (!puoCondividere) { scaricaCopia(fl); return copiaSalvata('Copia salvata in Download'); }
  try { await navigator.share({ files: [fl] }); return copiaSalvata(); }
  catch (e) {
    if (e.name === 'AbortError') return avviso('Copia non salvata');
    // se era servito troppo tempo per prepararla serve un secondo tocco
    apriFoglio('Copia pronta', `<p>La copia (${(fl.size / 1048576).toFixed(1)} MB) è pronta.</p><button class="btn primario pieno" id="btnCondividi">💾 Salva su OneDrive</button>
      <div class="nota">Si apre l'elenco di condivisione: scegli <b>OneDrive</b> (icona nuvola blu) → scegli la cartella → <b>Carica</b>.</div>
      <button class="btn pieno" style="margin-top:10px" id="btnScarica">⬇️ Salva invece nella cartella Download</button>`);
    $('#btnCondividi').onclick = async () => { try { await navigator.share({ files: [fl] }); chiudiFoglio(); copiaSalvata(); } catch (e2) { if (e2.name === 'AbortError') return; scaricaCopia(fl); chiudiFoglio(); copiaSalvata('Copia salvata in Download: caricala su OneDrive'); } };
    $('#btnScarica').onclick = () => { scaricaCopia(fl); chiudiFoglio(); copiaSalvata('Copia salvata in Download'); };
  }
}
// barra in basso: compare solo quando hai inserito o modificato qualcosa dopo l'ultima copia
function aggiornaBarraCopia() {
  const b = $('#barraCopia'); if (!b || !S) return;
  const n = S.modifiche || 0;
  b.classList.toggle('nascosto', !n);
  if (n && copiaVer !== n) preparaInAnticipo();
  if (n) $('#barraTesto').textContent = n === 1 ? '1 modifica non salvata' : n + ' modifiche non salvate';
  $('#btnAvviso').classList.toggle('nascosto', !('Notification' in window) || Notification.permission === 'granted');
}
window.aggiornaBarraCopia = aggiornaBarraCopia;
$('#btnSalvaDrive').onclick = () => esporta();
// a fine sessione (app chiusa o messa in secondo piano) con modifiche non salvate: notifica sul telefono
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'hidden' || !S || !S.modifiche) return;
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const reg = await navigator.serviceWorker.getRegistration();
  if (reg) reg.showNotification('Africa Twin – salva la copia', { body: `Hai ${S.modifiche} ${S.modifiche === 1 ? 'modifica' : 'modifiche'} non salvate. Tocca per salvarle su OneDrive.`, icon: 'icon-192.png', badge: 'icon-192.png', tag: 'copia', renotify: true, data: { url: './?salva=1' } });
});
// al ritorno nell'app la notifica non serve più
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible') return;
  const reg = await navigator.serviceWorker.getRegistration(); if (!reg) return;
  (await reg.getNotifications({ tag: 'copia' })).forEach(n => n.close());
});
window.attivaAvviso = async () => {
  if (!('Notification' in window)) return avviso('Questo telefono non supporta gli avvisi');
  let p = Notification.permission;
  if (p === 'default') { try { p = await Notification.requestPermission(); } catch { p = Notification.permission; } }
  if (p === 'granted') { avviso('🔔 Avviso attivato'); aggiornaBarraCopia(); if (!$('#foglio').classList.contains('nascosto')) $('#btnMenu').click(); return; }
  // il telefono ha bloccato le notifiche: vanno sbloccate dalle impostazioni
  apriFoglio('Attiva le notifiche', `<p>Il telefono ha <b>bloccato</b> le notifiche per questa app, quindi vanno attivate a mano (una volta sola):</p>
    <div class="card"><b>1.</b> Esci dall'app e <b>tieni premuta l'icona Africa Twin</b> → tocca <b>ⓘ Informazioni app</b>.<br><b>2.</b> Tocca <b>Notifiche</b> → attiva <b>Mostra notifiche</b>.<br><b>3.</b> Riapri l'app: in ⚙️ l'avviso risulterà <b>attivo</b>.</div>
    <div class="nota">Se non trovi la voce: apri <b>Chrome</b> → ⋮ → <b>Impostazioni</b> → <b>Impostazioni sito</b> → <b>Notifiche</b> → <b>cesare-wise.github.io</b> → <b>Consenti</b>.</div>
    <div class="nota">Anche senza notifiche la barra <b>"Salva su OneDrive"</b> continua a ricordarti di salvare.</div>`);
};
window.esporta = esporta;

document.querySelectorAll('nav button').forEach(b => b.onclick = () => {
  tab = b.dataset.tab; document.querySelectorAll('nav button').forEach(x => x.classList.toggle('attivo', x === b));
  disegna(); window.scrollTo(0, 0);
});
function disegna() {
  if (!S) return;
  $('#titolo').textContent = { home: 'Africa Twin', mete: 'Mete', man: 'Manutenzione', equip: 'Equipaggiamento', manuale: 'Manuale' }[tab];
  ({ home: vistaHome, mete: vistaMete, man: vistaMan, equip: vistaEquip, manuale: vistaManuale })[tab]();
}

// ---------- calcoli ----------
const kmAttuali = () => S.kmStorico.reduce((m, k) => Math.max(m, k.km), 0);
const ultimaMan = () => [...S.manutenzioni].sort(ordineMan)[0];
function ordineMan(a, b) { return (b.data || '').localeCompare(a.data || '') || (b.km || 0) - (a.km || 0); }
function ordineManReale(a, b) { // le voci senza data si collocano in base ai km
  const ka = a.km ?? 0, kb = b.km ?? 0;
  if (a.data && b.data) return b.data.localeCompare(a.data) || kb - ka;
  return kb - ka || (b.data || '').localeCompare(a.data || '');
}
function badgeData(d) {
  const g = giorniA(d); if (g === null) return '<span class="badge grigio">da impostare</span>';
  if (g < 0) return `<span class="badge rosso">scaduto da ${-g} gg</span>`;
  if (g <= 30) return `<span class="badge rosso">tra ${g} gg</span>`;
  if (g <= 60) return `<span class="badge giallo">tra ${g} gg</span>`;
  return `<span class="badge">tra ${g} gg</span>`;
}

// ---------- HOME ----------
function vistaHome() {
  const m = S.moto, km = kmAttuali(), u = [...S.manutenzioni].sort(ordineManReale)[0];
  const mancanoKm = m.prossimaKm ? m.prossimaKm - km : null;
  const bk = mancanoKm === null ? '' : mancanoKm < 0 ? `<span class="badge rosso">superati di ${numIt((-mancanoKm))} km</span>` : mancanoKm <= 1000 ? `<span class="badge giallo">mancano ${numIt(mancanoKm)} km</span>` : `<span class="badge">mancano ${numIt(mancanoKm)} km</span>`;
  const ultimoKm = S.kmStorico[S.kmStorico.length - 1];
  const doc = (tipo, nome) => {
    const d = S.documenti[tipo];
    return `<div class="riga"><div><b>${nome}</b>${d ? `<small>${esc(d.nome)} · caricato il ${dataF(d.caricato)}</small>` : '<small>Nessun PDF caricato</small>'}</div>
      <div style="display:flex;gap:6px">${d ? `<button class="btn piccolo primario" onclick="apriFile('${d.file}')">Apri</button>` : ''}
      <button class="btn piccolo" onclick="caricaDoc('${tipo}')">${d ? 'Sostituisci' : 'Carica PDF'}</button></div></div>`;
  };
  $('#vista').innerHTML = `
  <div class="card hero" style="background-image:url('${m.foto ? fileUrl(m.foto) : 'sfondo.jpg'}')">
    <div class="loghi"><img src="logo-honda.png" alt="Honda" class="l-honda"><img src="logo-africatwin.png" alt="Africa Twin" class="l-at"></div>
    <div class="hero-testo"><div class="modello">${esc(m.modello)}</div><div class="sotto">${esc(m.colore)} · ${m.cilindrata || ''} cc · ${esc(m.targa)}</div>
    <div class="azioni"><button class="btn piccolo" onclick="fotoMoto()">📷 ${m.foto ? 'Cambia sfondo' : 'Usa una tua foto'}</button>${m.foto ? '<button class="btn piccolo" onclick="togliFotoMoto()">Sfondo originale</button>' : ''}</div></div></div>

  <div class="card km"><div><small>KM ATTUALI</small><span class="valore">${numIt(km)}</span>
    <small>aggiornati il ${dataF(ultimoKm.data)}</small></div>
    <button class="btn primario" onclick="formKm()">Aggiorna km</button></div>

  <div class="card"><h3>Dati moto <button class="btn piccolo" onclick="formMoto()">Modifica</button></h3>
    <div class="griglia">
      <div class="dato"><small>Targa</small><b>${esc(m.targa)}</b></div>
      <div class="dato"><small>Immatricolazione</small><b>${dataF(m.immatricolazione)}</b></div>
      <div class="dato" style="grid-column:1/3" onclick="navigator.clipboard&&navigator.clipboard.writeText('${esc(m.telaio)}').then(()=>avviso('Telaio copiato'))"><small>N° telaio (tocca per copiare)</small><b>${esc(m.telaio)}</b></div>
      <div class="dato"><small>Data acquisto</small><b>${dataF(m.acquisto)}</b></div>
      <div class="dato"><small>Prezzo</small><b>${euro(m.prezzo)}</b></div>
    </div></div>

  <div class="card"><h3>Scadenze</h3>
    <div class="riga"><div><b>Bollo</b><small>${dataF(m.scadBollo) || '—'}</small></div>${badgeData(m.scadBollo)}</div>
    <div class="riga"><div><b>Assicurazione</b><small>${dataF(m.scadAssicurazione) || '—'} ${m.compagnia ? '· ' + esc(m.compagnia) : ''}</small></div>${badgeData(m.scadAssicurazione)}</div>
    <div class="riga"><div><b>Revisione</b><small>${dataF(m.scadRevisione) || '—'}</small></div>${badgeData(m.scadRevisione)}</div>
    ${S.equip.filter(e => e.scadenza).sort((a, b) => a.scadenza.localeCompare(b.scadenza)).map(e => `<div class="riga" onclick="vaiA('equip');apriEquip(${e.id})"><div><b>${ICO_EQ[e.categoria] || ''} ${esc(e.nome)}</b><small>${e.categoria === 'Airbag' ? 'Revisione ' : 'Scadenza '}${dataF(e.scadenza)}</small></div>${badgeData(e.scadenza)}</div>`).join('')}
  </div>

  <div class="card"><h3>Manutenzione</h3>
    <div class="riga"><div><small>ULTIMA</small><b>${u ? esc(u.titolo) : '—'}</b><small>${u ? [dataF(u.data), kmF(u.km), esc(u.luogo)].filter(Boolean).join(' · ') : ''}</small></div></div>
    <div class="riga"><div><small>PROSSIMA</small><b>${esc(m.prossimaDescr) || '—'}</b><small>${[m.prossimaData ? 'entro il ' + dataF(m.prossimaData) : '', m.prossimaKm ? 'o a ' + kmF(m.prossimaKm) : ''].filter(Boolean).join(' ')}</small></div>
      <div style="text-align:right">${m.prossimaData ? badgeData(m.prossimaData) : ''}<div style="height:4px"></div>${bk}</div></div>
    <div class="azioni"><button class="btn piccolo" onclick="formProssima()">Modifica prossima</button><button class="btn piccolo" onclick="vaiA('man')">Vedi storico</button></div>
  </div>

  <div class="card"><h3>Documenti</h3>${doc('libretto', 'Libretto di circolazione')}${doc('assicurazione', 'Assicurazione')}</div>`;
}
window.vaiA = t => document.querySelector(`nav button[data-tab="${t}"]`).click();

window.caricaDoc = async tipo => {
  const [f] = await scegliFile('application/pdf,image/*'); if (!f) return;
  try { avviso('Caricamento…'); const r = await carica(f); await chiama('PUT', '/api/documento/' + tipo, { file: r.id, nome: r.nome }); await ricarica(); avviso('Documento salvato'); }
  catch (e) { avviso(e.message); }
};
window.togliFotoMoto = async () => { await chiama('PUT', '/api/moto', { foto: null }); await ricarica(); };
window.fotoMoto = async () => {
  const [f] = await scegliFile('image/*'); if (!f) return;
  try { avviso('Caricamento…'); const r = await carica(f); await chiama('PUT', '/api/moto', { foto: r.id }); await ricarica(); }
  catch (e) { avviso(e.message); }
};
window.formKm = () => {
  const righe = [...S.kmStorico].map((k, i) => ({ ...k, i })).reverse().slice(0, 15).map(k =>
    `<div class="riga"><div><b>${kmF(k.km)}</b><small>${dataF(k.data)} ${esc(k.nota)}</small></div>${S.kmStorico.length > 1 ? `<button class="btn piccolo pericolo" onclick="togliKm(${k.i})">✕</button>` : ''}</div>`).join('');
  apriFoglio('Aggiorna km', `
    <label>Km letti sul contachilometri</label><input id="fKm" type="number" inputmode="numeric" value="${kmAttuali()}">
    <label>Data</label><input id="fKmData" type="date" value="${oggi()}">
    <label>Nota (facoltativa)</label><input id="fKmNota" placeholder="es. rientro dal giro in Francia">
    <div class="azioni"><button class="btn primario pieno" onclick="salvaKm()">Salva</button></div>
    <div class="nota">ℹ️ <b>Bluetooth:</b> la moto si collega al telefono con l'app Honda, ma Honda non permette ad altre app di leggere i km. Per questo vanno inseriti a mano: bastano 5 secondi a fine giro. Quando registri una manutenzione con i km, il contatore si aggiorna da solo.</div>
    <div class="card" style="margin-top:12px"><h3>Storico km</h3>${righe}</div>`);
};
window.salvaKm = async () => {
  try { await chiama('POST', '/api/km', { km: $('#fKm').value, data: $('#fKmData').value, nota: $('#fKmNota').value }); chiudiFoglio(); await ricarica(); avviso('Km aggiornati'); }
  catch (e) { avviso(e.message); }
};
window.togliKm = async i => { if (!confirm('Eliminare questa lettura?')) return; await chiama('DELETE', '/api/km?i=' + i); await ricarica(); formKm(); };

const campo = (id, et, val, tipo = 'text') => `<label>${et}</label><input id="${id}" type="${tipo}" value="${esc(val ?? '')}" ${tipo === 'number' ? 'inputmode="decimal" step="any"' : ''}>`;
window.formMoto = () => {
  const m = S.moto;
  apriFoglio('Dati moto', campo('mModello', 'Modello', m.modello) + campo('mColore', 'Colore', m.colore) + campo('mTarga', 'Targa', m.targa) +
    campo('mTelaio', 'N° telaio', m.telaio) + campo('mImm', 'Immatricolazione', m.immatricolazione, 'date') + campo('mAcq', 'Data acquisto', m.acquisto, 'date') +
    campo('mPrezzo', 'Prezzo (€)', m.prezzo, 'number') + campo('mCc', 'Cilindrata (cc)', m.cilindrata, 'number') +
    '<div class="sezione">Scadenze</div>' + campo('mBollo', 'Scadenza bollo', m.scadBollo, 'date') + campo('mAss', 'Scadenza assicurazione', m.scadAssicurazione, 'date') +
    campo('mComp', 'Compagnia assicurativa', m.compagnia) + campo('mRev', 'Scadenza revisione', m.scadRevisione, 'date') +
    '<div class="azioni"><button class="btn primario pieno" onclick="salvaMoto()">Salva</button></div>');
};
window.salvaMoto = async () => {
  const v = id => $('#' + id).value;
  try {
    await chiama('PUT', '/api/moto', { modello: v('mModello'), colore: v('mColore'), targa: v('mTarga'), telaio: v('mTelaio'), immatricolazione: v('mImm'), acquisto: v('mAcq'),
      prezzo: v('mPrezzo'), cilindrata: v('mCc'), scadBollo: v('mBollo'), scadAssicurazione: v('mAss'), compagnia: v('mComp'), scadRevisione: v('mRev') });
    chiudiFoglio(); await ricarica(); avviso('Dati salvati');
  } catch (e) { avviso(e.message); }
};
window.formProssima = () => {
  const m = S.moto;
  apriFoglio('Prossima manutenzione', campo('pDescr', 'Cosa fare', m.prossimaDescr) + campo('pData', 'Entro la data', m.prossimaData, 'date') + campo('pKm', 'Oppure entro i km', m.prossimaKm, 'number') +
    '<div class="nota">Vale la scadenza che arriva prima. Se l\'ultimo tagliando è stato fatto a una certa data e a certi km, aggiungi l\'intervallo indicato nel libretto di uso e manutenzione Honda.</div>' +
    '<div class="azioni"><button class="btn primario pieno" onclick="salvaProssima()">Salva</button></div>');
};
window.salvaProssima = async () => {
  try { await chiama('PUT', '/api/moto', { prossimaDescr: $('#pDescr').value, prossimaData: $('#pData').value, prossimaKm: $('#pKm').value }); chiudiFoglio(); await ricarica(); avviso('Salvato'); }
  catch (e) { avviso(e.message); }
};

// ---------- METE ----------
const CAT = ['Colli e passi', 'Strade suggestive', 'Gallerie', 'Altro'];
function meteFiltrate() {
  const t = filtroMete.testo.toLowerCase();
  return S.mete.filter(m => (filtroMete.stato === 'tutte' || (filtroMete.stato === 'fatte') === m.fatto) &&
    (filtroMete.cat === 'Tutte' || m.categoria === filtroMete.cat) && (!t || m.nome.toLowerCase().includes(t)));
}
function vistaMete() {
  const tot = S.mete.length, fatte = S.mete.filter(m => m.fatto).length;
  const cats = [...new Set([...CAT.filter(c => S.mete.some(m => m.categoria === c)), ...S.mete.map(m => m.categoria)])];
  const lista = meteFiltrate();
  let html = `<div class="card"><div class="riga" style="padding:0"><div><b>${fatte} fatte su ${tot}</b><small>${tot - fatte} ancora da fare</small></div><button class="btn primario piccolo" onclick="formMeta()">+ Nuova meta</button></div>
    <div class="progresso"><div style="width:${tot ? fatte / tot * 100 : 0}%"></div></div></div>
    <input class="cerca" id="cercaMeta" placeholder="🔍 Cerca una meta…" value="${esc(filtroMete.testo)}">
    <div class="chips">${['tutte', 'da fare', 'fatte'].map(s => `<span class="chip ${filtroMete.stato === s ? 'attivo' : ''}" onclick="filtraMete('stato','${s}')">${s[0].toUpperCase() + s.slice(1)}</span>`).join('')}</div>
    <div class="chips">${['Tutte', ...cats].map(c => `<span class="chip ${filtroMete.cat === c ? 'attivo' : ''}" onclick="filtraMete('cat','${esc(c)}')">${esc(c)}</span>`).join('')}</div>`;
  for (const c of cats) {
    const l = lista.filter(m => m.categoria === c).sort((a, b) => (b.altezza || 0) - (a.altezza || 0) || a.nome.localeCompare(b.nome));
    if (!l.length) continue;
    html += `<div class="sezione">${esc(c)} (${l.length})</div>` + l.map(m => `
      <div class="meta" onclick="apriMeta(${m.id})">
        <div class="mini">${m.foto.length ? `<img src="${fileUrl(m.foto[0])}" loading="lazy" alt="">` : (c === 'Gallerie' ? '🚇' : c === 'Strade suggestive' ? '🛣️' : '⛰️')}</div>
        <div class="info"><b>${esc(m.nome)}</b><small>${m.altezza ? numIt(m.altezza) + ' m' : ''}${m.foto.length ? ' · 📷 ' + m.foto.length : ''}${m.data ? ' · ' + dataF(m.data) : ''}</small></div>
        <div class="spunta ${m.fatto ? 'si' : ''}" onclick="event.stopPropagation();spunta(${m.id})">${m.fatto ? '✓' : ''}</div>
      </div>`).join('');
  }
  if (!lista.length) html += '<div class="vuoto">Nessuna meta trovata</div>';
  $('#vista').innerHTML = html;
  const i = $('#cercaMeta'); i.oninput = () => { filtroMete.testo = i.value; const pos = i.selectionStart; vistaMete(); const n = $('#cercaMeta'); n.focus(); n.setSelectionRange(pos, pos); };
}
window.filtraMete = (k, v) => { filtroMete[k] = v; vistaMete(); };
window.spunta = async id => {
  const m = S.mete.find(x => x.id === id), ora = !m.fatto;
  await chiama('PUT', '/api/mete/' + id, { fatto: ora, data: ora && !m.data ? oggi() : m.data });
  await ricarica(); avviso(ora ? '✓ ' + m.nome + ' fatta!' : 'Segnata da fare');
};
window.apriMeta = id => {
  const m = S.mete.find(x => x.id === id);
  apriFoglio(m.nome, `
    <div class="card"><div class="riga" style="padding:0"><div><b>${esc(m.categoria)}</b><small>${m.altezza ? numIt(m.altezza) + ' m s.l.m.' : ''}</small></div>
      <button class="btn ${m.fatto ? 'primario' : ''}" onclick="spunta(${m.id}).then(()=>apriMeta(${m.id}))">${m.fatto ? '✓ Fatta' : 'Segna come fatta'}</button></div>
      ${m.data ? `<small style="color:var(--grigio)">Fatta il ${dataF(m.data)}</small>` : ''}</div>
    <div class="card"><h3>Foto (${m.foto.length}) <button class="btn piccolo primario" onclick="aggiungiFoto(${m.id})">📷 Aggiungi</button></h3>
      ${m.foto.length ? `<div class="galleria">${m.foto.map(f => `<div><img src="${fileUrl(f)}" onclick="visore('${fileUrl(f)}')" alt=""><button onclick="togliFoto(${m.id},'${f}')">✕</button></div>`).join('')}</div>` : '<small style="color:var(--grigio)">Nessuna foto. Tocca "Aggiungi" per scattarla o sceglierla dalla galleria.</small>'}
    </div>
    ${m.note ? `<div class="card"><h3>Note</h3>${esc(m.note).replace(/\n/g, '<br>')}</div>` : ''}
    <div class="azioni"><button class="btn" onclick="formMeta(${m.id})">✏️ Modifica</button>
      <a class="btn" target="_blank" href="https://www.google.com/maps/search/${encodeURIComponent(m.nome)}">🗺️ Mappa</a>
      <button class="btn pericolo" onclick="eliminaMeta(${m.id})">Elimina</button></div>`);
};
window.visore = visore; window.chiudiFoglio = chiudiFoglio;
window.aggiungiFoto = async id => {
  const files = await scegliFile('image/*', true); if (!files.length) return;
  try {
    const m = S.mete.find(x => x.id === id), nuove = [];
    for (let i = 0; i < files.length; i++) { avviso(`Caricamento foto ${i + 1} di ${files.length}…`); nuove.push((await carica(files[i])).id); }
    await chiama('PUT', '/api/mete/' + id, { foto: [...m.foto, ...nuove] }); await ricarica(); apriMeta(id); avviso('Foto salvate');
  } catch (e) { avviso(e.message); }
};
window.togliFoto = async (id, f) => {
  if (!confirm('Eliminare questa foto?')) return;
  const m = S.mete.find(x => x.id === id);
  await chiama('PUT', '/api/mete/' + id, { foto: m.foto.filter(x => x !== f) }); await ricarica(); apriMeta(id);
};
window.formMeta = id => {
  const m = id ? S.mete.find(x => x.id === id) : { nome: '', categoria: filtroMete.cat !== 'Tutte' ? filtroMete.cat : 'Colli e passi', altezza: '', fatto: false, data: '', note: '' };
  const cats = [...new Set([...CAT, ...S.mete.map(x => x.categoria)])];
  apriFoglio(id ? 'Modifica meta' : 'Nuova meta', campo('eNome', 'Nome', m.nome) +
    `<label>Categoria</label><select id="eCat">${cats.map(c => `<option ${c === m.categoria ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>` +
    campo('eAlt', 'Altitudine (m)', m.altezza, 'number') + `<label><input type="checkbox" id="eFatto" style="width:auto" ${m.fatto ? 'checked' : ''}> Già fatta</label>` +
    campo('eData', 'Data in cui l\'hai fatta', m.data, 'date') + `<label>Note</label><textarea id="eNote">${esc(m.note)}</textarea>` +
    `<div class="azioni"><button class="btn primario pieno" onclick="salvaMeta(${id || 0})">Salva</button></div>`);
};
window.salvaMeta = async id => {
  const b = { nome: $('#eNome').value, categoria: $('#eCat').value, altezza: $('#eAlt').value, fatto: $('#eFatto').checked, data: $('#eData').value, note: $('#eNote').value };
  if (!b.nome.trim()) return avviso('Scrivi il nome della meta');
  try { const r = id ? await chiama('PUT', '/api/mete/' + id, b) : await chiama('POST', '/api/mete', b); await ricarica(); apriMeta(r.id); avviso('Meta salvata'); }
  catch (e) { avviso(e.message); }
};
window.eliminaMeta = async id => { if (!confirm('Eliminare questa meta e le sue foto?')) return; await chiama('DELETE', '/api/mete/' + id); chiudiFoglio(); await ricarica(); };

// ---------- MANUTENZIONE ----------
function vistaMan() {
  const tot = S.manutenzioni.reduce((s, m) => s + (m.costo || 0), 0);
  const t = filtroMan.toLowerCase();
  const lista = [...S.manutenzioni].sort(ordineManReale).filter(m => !t || JSON.stringify([m.titolo, m.luogo, m.note, m.ricambi]).toLowerCase().includes(t));
  $('#vista').innerHTML = `
    <div class="totali"><div class="card"><b>${euro(tot)}</b><small>spesi in manutenzione</small></div><div class="card"><b>${S.manutenzioni.length}</b><small>interventi</small></div></div>
    <button class="btn primario pieno" onclick="formMan()" style="margin-bottom:8px">+ Nuova manutenzione</button>
    <div class="chips"><span class="chip" onclick="manualeSu('Programma di manutenzione')">📖 Programma tagliandi</span><span class="chip" onclick="manualeSu('Olio motore')">📖 Olio motore</span><span class="chip" onclick="manualeSu('Catena di trasmissione')">📖 Catena</span><span class="chip" onclick="manualeSu('Freni')">📖 Freni</span><span class="chip" onclick="manualeSu('Elementi essenziali')">📖 Pneumatici e controlli</span></div>
    <input class="cerca" id="cercaMan" placeholder="🔍 Cerca (tagliando, pastiglie, Capello…)" value="${esc(filtroMan)}">
    ${lista.map(m => `
      <div class="man" onclick="espandi(${m.id})">
        <div class="testa"><div><b>${esc(m.titolo)}</b><br><small>${[m.data ? dataF(m.data) : '<span style="color:var(--rosso)">data da inserire</span>', kmF(m.km), esc(m.luogo)].filter(Boolean).join(' · ')}</small></div>
        <div class="prezzo">${euro(m.costo)}</div></div>
        ${aperta === m.id ? dettaglioMan(m) : ''}
      </div>`).join('') || '<div class="vuoto">Nessuna manutenzione trovata</div>'}
    <div class="card" style="margin-top:14px"><h3>Durate rilevate</h3>${S.durate.map(d => `<div class="riga"><span>${esc(d[0])}</span><b>${esc(d[1])}</b></div>`).join('')}</div>`;
  const i = $('#cercaMan'); i.oninput = () => { filtroMan = i.value; const pos = i.selectionStart; vistaMan(); const n = $('#cercaMan'); n.focus(); n.setSelectionRange(pos, pos); };
}
function dettaglioMan(m) {
  return `<div class="dett" onclick="event.stopPropagation()">
    ${m.ricambi.length ? '<b>Ricambi e lavori</b>' + m.ricambi.map(r => `<div class="ricambio">${esc(r.descrizione)}${r.prezzo !== null && r.prezzo !== undefined ? ` — <b>${euro(r.prezzo)}</b>` : ''}
      <small>${[r.codice ? 'Cod. ' + esc(r.codice) : '', r.qta ? 'Q.tà ' + r.qta : '', r.presso ? 'Presso: ' + esc(r.presso) : ''].filter(Boolean).join(' · ')}</small></div>`).join('') : ''}
    ${m.note ? `<div class="nota" style="background:#f6f6f8">${esc(m.note).replace(/\n/g, '<br>')}</div>` : ''}
    ${m.allegati.length ? '<div style="margin-top:8px"><b>Allegati</b>' + m.allegati.map(a => `<div><a href="#" onclick="event.preventDefault();apriFile('${a.file}')">📎 ${esc(a.nome)}</a></div>`).join('') + '</div>' : ''}
    <div class="azioni"><button class="btn piccolo" onclick="formMan(${m.id})">✏️ Modifica</button><button class="btn piccolo" onclick="formMan(${m.id},true)">⧉ Duplica</button><button class="btn piccolo pericolo" onclick="eliminaMan(${m.id})">Elimina</button></div></div>`;
}
window.espandi = id => { aperta = aperta === id ? null : id; vistaMan(); };
let bozza = null;
window.formMan = (id, duplica) => {
  const o = id ? S.manutenzioni.find(x => x.id === id) : null;
  bozza = o ? JSON.parse(JSON.stringify(o)) : { titolo: '', data: oggi(), km: kmAttuali(), luogo: '', costo: '', note: '', ricambi: [{ codice: '', descrizione: '', qta: 1, prezzo: '', presso: '' }], allegati: [] };
  if (duplica) { delete bozza.id; bozza.data = oggi(); bozza.km = kmAttuali(); bozza.allegati = []; }
  const titoli = [...new Set(S.manutenzioni.map(m => m.titolo))], luoghi = [...new Set(S.manutenzioni.map(m => m.luogo).filter(Boolean))];
  apriFoglio(id && !duplica ? 'Modifica manutenzione' : 'Nuova manutenzione', `
    ${campo('nTitolo', 'Intervento', bozza.titolo)}<datalist id="dlTitoli">${titoli.map(t => `<option value="${esc(t)}">`).join('')}</datalist>
    <div class="griglia"><div>${campo('nData', 'Data', bozza.data, 'date')}</div><div>${campo('nKm', 'Km', bozza.km, 'number')}</div></div>
    ${campo('nLuogo', 'Luogo / officina', bozza.luogo)}<datalist id="dlLuoghi">${luoghi.map(t => `<option value="${esc(t)}">`).join('')}</datalist>
    <div class="sezione">Ricambi e lavori</div><div id="nRicambi"></div>
    <button class="btn piccolo" onclick="leggiRicambi();bozza.ricambi.push({codice:'',descrizione:'',qta:1,prezzo:'',presso:''});disegnaRicambi()">+ Aggiungi riga</button>
    <label>Costo totale (€)</label><div style="display:flex;gap:6px"><input id="nCosto" type="number" inputmode="decimal" step="any" value="${bozza.costo ?? ''}"><button class="btn piccolo" onclick="calcolaTot()">Somma righe</button></div>
    <label>Note</label><textarea id="nNote">${esc(bozza.note)}</textarea>
    <div class="sezione">Allegati (fatture, scontrini)</div><div id="nAllegati"></div>
    <button class="btn piccolo" onclick="aggiungiAllegato()">📎 Allega PDF o foto</button>
    <div class="azioni"><button class="btn primario pieno" onclick="salvaMan(${id && !duplica ? id : 0})">Salva manutenzione</button></div>`);
  $('#nTitolo').setAttribute('list', 'dlTitoli'); $('#nLuogo').setAttribute('list', 'dlLuoghi');
  disegnaRicambi(); disegnaAllegati();
};
window.disegnaRicambi = () => {
  $('#nRicambi').innerHTML = bozza.ricambi.map((r, i) => `<div class="rcard">
    <input data-i="${i}" data-k="descrizione" placeholder="Descrizione (es. filtro olio)" value="${esc(r.descrizione)}">
    <div class="r2"><input data-i="${i}" data-k="codice" placeholder="Codice" value="${esc(r.codice)}"><input data-i="${i}" data-k="presso" placeholder="Acquistato presso" value="${esc(r.presso)}"></div>
    <div class="r2"><input data-i="${i}" data-k="qta" type="number" inputmode="decimal" placeholder="Q.tà" value="${r.qta ?? ''}"><input data-i="${i}" data-k="prezzo" type="number" inputmode="decimal" step="any" placeholder="Prezzo €" value="${r.prezzo ?? ''}"></div>
    <button class="btn piccolo pericolo" onclick="leggiRicambi();bozza.ricambi.splice(${i},1);disegnaRicambi()">Rimuovi riga</button></div>`).join('');
};
window.leggiRicambi = () => document.querySelectorAll('#nRicambi input').forEach(x => bozza.ricambi[x.dataset.i][x.dataset.k] = x.value);
window.calcolaTot = () => { leggiRicambi(); $('#nCosto').value = bozza.ricambi.reduce((s, r) => s + (Number(r.prezzo) || 0), 0).toFixed(2); };
function disegnaAllegati() {
  $('#nAllegati').innerHTML = bozza.allegati.map((a, i) => `<div class="riga"><span>📎 ${esc(a.nome)}</span><button class="btn piccolo pericolo" onclick="bozza.allegati.splice(${i},1);disegnaAllegati()">✕</button></div>`).join('');
}
window.disegnaAllegati = disegnaAllegati;
window.aggiungiAllegato = async () => {
  const files = await scegliFile('application/pdf,image/*', true);
  try { for (const f of files) { avviso('Caricamento…'); const r = await carica(f); bozza.allegati.push({ file: r.id, nome: r.nome }); } disegnaAllegati(); }
  catch (e) { avviso(e.message); }
};
window.salvaMan = async id => {
  leggiRicambi();
  const b = { ...bozza, titolo: $('#nTitolo').value, data: $('#nData').value, km: $('#nKm').value, luogo: $('#nLuogo').value, costo: $('#nCosto').value, note: $('#nNote').value };
  if (!b.titolo.trim()) return avviso('Scrivi che intervento hai fatto');
  try {
    const r = id ? await chiama('PUT', '/api/manutenzioni/' + id, b) : await chiama('POST', '/api/manutenzioni', b);
    aperta = r.id; chiudiFoglio(); await ricarica(); avviso('Manutenzione salvata');
    if (!id) setTimeout(() => { if (confirm('Vuoi aggiornare anche la "prossima manutenzione" in Home?')) { vaiA('home'); formProssima(); } }, 400);
  } catch (e) { avviso(e.message); }
};
window.eliminaMan = async id => { if (!confirm('Eliminare questa manutenzione?')) return; await chiama('DELETE', '/api/manutenzioni/' + id); aperta = null; await ricarica(); };


// ---------- EQUIPAGGIAMENTO (abbigliamento, airbag, caschi, accessori) ----------
const CAT_EQ = ['Airbag', 'Caschi', 'Giacche', 'Pantaloni', 'Guanti', 'Stivali', 'Protezioni', 'Altro abbigliamento', 'Interfono e elettronica', 'Accessori moto'];
const ICO_EQ = { 'Airbag': '🦺', 'Caschi': '<i class="ico-casco"></i>', 'Giacche': '<i class="ico-m" style="--ico:url(ico-giacca.png)"></i>', 'Pantaloni': '<i class="ico-m" style="--ico:url(ico-pantaloni.png)"></i>', 'Guanti': '<i class="ico-m" style="--ico:url(ico-guanti.png)"></i>', 'Stivali': '<i class="ico-m" style="--ico:url(ico-stivali.png)"></i>', 'Protezioni': '🛡️', 'Altro abbigliamento': '👕', 'Interfono e elettronica': '🎧', 'Accessori moto': '🧰' };
const filtroEq = { testo: '', gruppo: 'Tutto' };
const isAccessorio = e => e.categoria === 'Accessori moto' || e.categoria === 'Interfono e elettronica';
function categorieEq() { return [...new Set([...CAT_EQ, ...S.equip.map(e => e.categoria)])]; }
function vistaEquip() {
  const t = filtroEq.testo.toLowerCase();
  const totAbb = S.equip.filter(e => !isAccessorio(e)).reduce((s, e) => s + (e.prezzo || 0), 0);
  const totAcc = S.equip.filter(isAccessorio).reduce((s, e) => s + (e.prezzo || 0), 0);
  const lista = S.equip.filter(e => (filtroEq.gruppo === 'Tutto' || (filtroEq.gruppo === 'Abbigliamento' ? !isAccessorio(e) : filtroEq.gruppo === 'Accessori' ? isAccessorio(e) : e.categoria === filtroEq.gruppo)) &&
    (!t || [e.nome, e.fornitore, e.chi, e.note, e.categoria].join(' ').toLowerCase().includes(t)));
  let html = `<div class="totali"><div class="card"><b>${euro(totAbb)}</b><small>abbigliamento</small></div><div class="card"><b>${euro(totAcc)}</b><small>accessori</small></div></div>
    <button class="btn primario pieno" onclick="formEquip()" style="margin-bottom:12px">+ Aggiungi</button>
    
    <input class="cerca" id="cercaEq" placeholder="🔍 Cerca (casco, Dainese, Sabry…)" value="${esc(filtroEq.testo)}">
    <div class="chips">${['Tutto', 'Abbigliamento', 'Accessori', ...categorieEq().filter(c => S.equip.some(e => e.categoria === c))].map(c => `<span class="chip ${filtroEq.gruppo === c ? 'attivo' : ''}" onclick="filtroEq.gruppo='${esc(c)}';vistaEquip()">${ICO_EQ[c] || ''} ${esc(c)}</span>`).join('')}</div>`;
  for (const c of categorieEq()) {
    const l = lista.filter(e => e.categoria === c); if (!l.length) continue;
    html += `<div class="sezione">${ICO_EQ[c] || '•'} ${esc(c)} (${l.length}) · ${euro(l.reduce((s, e) => s + (e.prezzo || 0), 0))}</div>` + l.map(e => `
      <div class="meta" onclick="apriEquip(${e.id})">
        <div class="mini">${e.foto.length ? `<img src="${fileUrl(e.foto[0])}" loading="lazy" alt="">` : (ICO_EQ[c] || '📦')}</div>
        <div class="info"><b>${esc(e.nome)}</b><small>${[e.chi && e.chi !== 'Cesare' ? esc(e.chi) : '', esc(e.fornitore)].filter(Boolean).join(' · ')}</small>
          ${e.scadenza ? `<div style="margin-top:3px">${badgeData(e.scadenza)}</div>` : (c === 'Airbag' || c === 'Caschi') && /scade/i.test(e.note) ? '<div style="margin-top:3px"><span class="badge grigio">scadenza da inserire</span></div>' : ''}</div>
        <div class="prezzo" style="font-weight:800">${e.prezzo ? euro(e.prezzo) : ''}</div>
      </div>`).join('');
  }
  if (!lista.length && S.equip.length) html += '<div class="vuoto">Nessun elemento trovato</div>';
  $('#vista').innerHTML = html;
  const i = $('#cercaEq'); i.oninput = () => { filtroEq.testo = i.value; const pos = i.selectionStart; vistaEquip(); const n = $('#cercaEq'); n.focus(); n.setSelectionRange(pos, pos); };
}
window.filtroEq = filtroEq; window.vistaEquip = vistaEquip;
window.apriEquip = id => {
  const e = S.equip.find(x => x.id === id);
  const riga = (et, v) => v ? `<div class="riga"><small>${et}</small><b style="text-align:right">${v}</b></div>` : '';
  const scadEt = e.categoria === 'Airbag' ? 'Prossima revisione' : 'Scadenza';
  apriFoglio(e.nome, `
    <div class="card">${riga('Categoria', (ICO_EQ[e.categoria] || '') + ' ' + esc(e.categoria))}${riga('Di', esc(e.chi))}${riga('Prezzo', euro(e.prezzo))}${riga('Acquistato presso', esc(e.fornitore))}
      ${riga('Data acquisto', dataF(e.dataAcquisto))}${riga('Taglia', esc(e.taglia))}${riga('N° di serie', esc(e.seriale))}
      ${riga('Ultima revisione', dataF(e.ultimaRevisione))}${e.scadenza ? `<div class="riga"><small>${scadEt}</small><div style="text-align:right"><b>${dataF(e.scadenza)}</b><br>${badgeData(e.scadenza)}</div></div>` : ''}</div>
    <div class="card"><h3>Foto (${e.foto.length}) <button class="btn piccolo primario" onclick="fotoEquip(${e.id})">📷 Aggiungi</button></h3>
      ${e.foto.length ? `<div class="galleria">${e.foto.map(f => `<div><img src="${fileUrl(f)}" onclick="visore('${fileUrl(f)}')" alt=""><button onclick="togliFotoEquip(${e.id},'${f}')">✕</button></div>`).join('')}</div>` : '<small style="color:var(--grigio)">Nessuna foto (anche dello scontrino o della garanzia).</small>'}</div>
    ${e.note ? `<div class="card"><h3>Note</h3>${esc(e.note).replace(/\n/g, '<br>')}</div>` : ''}
    ${e.categoria === 'Airbag' ? `<div class="azioni"><button class="btn primario" onclick="revisioneFatta(${e.id})">✓ Revisione fatta oggi</button></div>` : ''}
    <div class="azioni"><button class="btn" onclick="formEquip(${e.id})">✏️ Modifica</button><button class="btn" onclick="formEquip(${e.id},true)">⧉ Duplica</button><button class="btn pericolo" onclick="eliminaEquip(${e.id})">Elimina</button></div>`);
};
window.formEquip = (id, duplica) => {
  const e = id ? { ...S.equip.find(x => x.id === id) } : { nome: '', categoria: filtroEq.gruppo !== 'Tutto' && CAT_EQ.includes(filtroEq.gruppo) ? filtroEq.gruppo : 'Accessori moto', chi: 'Cesare', fornitore: '', prezzo: '', dataAcquisto: oggi(), taglia: '', seriale: '', ultimaRevisione: '', scadenza: '', note: '' };
  if (duplica) { e.nome += ' (copia)'; }
  const fornitori = [...new Set(S.equip.map(x => x.fornitore).filter(Boolean))].sort();
  apriFoglio(id && !duplica ? 'Modifica' : 'Nuovo elemento', campo('qNome', 'Nome / modello', e.nome) +
    `<label>Categoria</label><select id="qCat">${categorieEq().map(c => `<option ${c === e.categoria ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>` +
    `<div class="griglia"><div>${campo('qChi', 'Di chi', e.chi)}</div><div>${campo('qPrezzo', 'Prezzo (€)', e.prezzo, 'number')}</div></div>` +
    campo('qForn', 'Acquistato presso', e.fornitore) + `<datalist id="dlForn">${fornitori.map(f => `<option value="${esc(f)}">`).join('')}</datalist>` +
    `<div class="griglia"><div>${campo('qAcq', 'Data acquisto', e.dataAcquisto, 'date')}</div><div>${campo('qTaglia', 'Taglia', e.taglia)}</div></div>` +
    campo('qSer', 'N° di serie', e.seriale) +
    `<div class="griglia"><div>${campo('qRev', 'Ultima revisione', e.ultimaRevisione, 'date')}</div><div>${campo('qScad', 'Scadenza / prossima revisione', e.scadenza, 'date')}</div></div>` +
    `<div class="nota">Airbag: metti la data della prossima revisione. Casco: la data di scadenza (di solito 5 anni dalla produzione). Compariranno nelle Scadenze della Home.</div>` +
    `<label>Note</label><textarea id="qNote">${esc(e.note)}</textarea>` +
    `<div class="azioni"><button class="btn primario pieno" onclick="salvaEquip(${id && !duplica ? id : 0})">Salva</button></div>`);
  $('#qForn').setAttribute('list', 'dlForn');
};
window.salvaEquip = async id => {
  const v = k => $('#' + k).value;
  const b = { nome: v('qNome'), categoria: v('qCat'), chi: v('qChi'), prezzo: v('qPrezzo'), fornitore: v('qForn'), dataAcquisto: v('qAcq'), taglia: v('qTaglia'), seriale: v('qSer'), ultimaRevisione: v('qRev'), scadenza: v('qScad'), note: v('qNote') };
  if (!b.nome.trim()) return avviso('Scrivi il nome');
  try { const r = id ? await chiama('PUT', '/api/equip/' + id, b) : await chiama('POST', '/api/equip', b); disegna(); apriEquip(r.id); avviso('Salvato'); }
  catch (err) { avviso(err.message); }
};
window.fotoEquip = async id => {
  const files = await scegliFile('image/*', true); if (!files.length) return;
  const e = S.equip.find(x => x.id === id), nuove = [];
  try { for (let i = 0; i < files.length; i++) { avviso(`Caricamento foto ${i + 1} di ${files.length}…`); nuove.push((await carica(files[i])).id); }
    await chiama('PUT', '/api/equip/' + id, { foto: [...e.foto, ...nuove] }); disegna(); apriEquip(id); avviso('Foto salvate'); }
  catch (err) { avviso(err.message); }
};
window.togliFotoEquip = async (id, f) => {
  if (!confirm('Eliminare questa foto?')) return;
  const e = S.equip.find(x => x.id === id); await chiama('PUT', '/api/equip/' + id, { foto: e.foto.filter(x => x !== f) }); disegna(); apriEquip(id);
};
window.revisioneFatta = async id => {
  const anni = prompt('Revisione fatta oggi. Tra quanti anni la prossima?', '2'); if (anni === null) return;
  const d = new Date(); d.setFullYear(d.getFullYear() + (Number(anni) || 2));
  await chiama('PUT', '/api/equip/' + id, { ultimaRevisione: oggi(), scadenza: d.toISOString().slice(0, 10) }); disegna(); apriEquip(id); avviso('Revisione registrata');
};
window.eliminaEquip = async id => { if (!confirm('Eliminare questo elemento e le sue foto?')) return; await chiama('DELETE', '/api/equip/' + id); chiudiFoglio(); disegna(); };
window.importaEquip = async () => {
  const [f] = await scegliFile('.json,.txt,application/json,text/plain'); if (!f) return;
  try {
    const j = JSON.parse(await f.text()); const l = j.equip || (j.dati && j.dati.equip);
    if (!Array.isArray(l)) throw new Error('File non valido');
    const nomi = new Set(S.equip.map(e => e.id)); let n = 0;
    for (const e of l) if (!nomi.has(e.id)) { S.equip.push({ ...e, foto: [] }); n++; }
    S.modifiche = (S.modifiche || 0) + 1; aggiornaBarraCopia();
    await salvaDb(); disegna(); avviso(`Importati ${n} elementi`);
  } catch (err) { avviso('Impossibile importare: ' + err.message); }
};


// ---------- MANUALE D'USO E MANUTENZIONE (CRF1100L) ----------
const MAN = { s: null, testo: null, q: '', aperti: {} };
const CACHE_MAN = 'africatwin-manuale-1';
const PER_STRISCIA = 8;
const normal = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, "'");
const RAPIDE = ['Olio motore', 'Pressione pneumatici', 'Catena', 'Programma di manutenzione', 'Fusibili', 'Spie', 'Batteria', 'Liquido freni', 'Pastiglie', 'Foratura', 'Sospensione', 'DCT', 'Lampadina', 'Refrigerante', 'Torque Control', 'Cruise control'];
async function caricaManuale() {
  if (MAN.s) return;
  MAN.s = await (await fetch('manuale/struttura.json')).json();
  fetch('manuale/testo.json').then(r => r.json()).then(t => { MAN.testo = t.map(normal); MAN.testoOrig = t; if (tab === 'manuale' && MAN.q) vistaManuale(); });
}
const stampata = p => p - MAN.s.off;                 // numero di pagina scritto sul manuale
const pdfDa = n => n + MAN.s.off;
function htmlPagina(p) {
  const k = Math.floor((p - 1) / PER_STRISCIA), n = Math.min(PER_STRISCIA, MAN.s.pagine - k * PER_STRISCIA), j = (p - 1) % PER_STRISCIA;
  const pos = n > 1 ? j / (n - 1) * 100 : 0;
  return `<div class="pag" id="pag${p}" style="background-image:url('manuale/s${String(k + 1).padStart(2, '0')}.jpg');background-size:100% ${n * 100}%;background-position:0 ${pos}%" onclick="zoomPagina(${p})"></div>
    <div class="pag-num">${stampata(p) > 0 ? 'P. ' + stampata(p) : ''}</div>`;
}
const argomentoDi = p => MAN.s.argomenti.find(a => a.da <= p && p <= a.a);
async function vistaManuale() {
  $('#vista').innerHTML = '<div class="vuoto">Caricamento del manuale…</div>';
  try { await caricaManuale(); } catch { $('#vista').innerHTML = '<div class="vuoto">Manuale non disponibile senza connessione. Collegati a internet e riprova.</div>'; return; }
  const q = MAN.q.trim();
  let html = `<div class="card" style="padding:12px"><b>📖 Honda CRF1100L Africa Twin</b><br><small style="color:var(--grigio)">Uso e manutenzione · ${MAN.s.pagine} pagine. La tua moto: <b>CRF1100L/DCT</b>.</small></div>
    <input class="cerca" id="cercaMan2" placeholder="🔍 Cerca nel manuale (es. olio, catena, spia…)" value="${esc(MAN.q)}">
    <div class="chips">${RAPIDE.map(r => `<span class="chip" onclick="cercaManuale('${r}')">${r}</span>`).join('')}</div>`;
  if (!q) {
    const capitoli = [...new Set(MAN.s.argomenti.map(a => a.cap))];
    html += capitoli.map(c => {
      const l = MAN.s.argomenti.filter(a => a.cap === c), aperto = MAN.aperti[c];
      return `<div class="card" style="padding:0;overflow:hidden"><div class="cap-testa" onclick="MAN.aperti['${c}']=!MAN.aperti['${c}'];vistaManuale()"><b>${esc(c)}</b><span>${l.length} ${aperto ? '▲' : '▼'}</span></div>
        ${aperto ? l.map(a => `<div class="arg" onclick="apriArgomento(${MAN.s.argomenti.indexOf(a)})"><span>${esc(a.titolo)}</span><small>P. ${Math.max(1, stampata(a.da))}</small></div>`).join('') : ''}</div>`;
    }).join('');
    html += `<div class="azioni"><button class="btn pieno" onclick="scaricaManuale()">⬇️ Salva il manuale nel telefono (per usarlo senza internet)</button></div>`;
  } else html += risultatiManuale(q);
  $('#vista').innerHTML = html;
  const i = $('#cercaMan2');
  i.oninput = () => { clearTimeout(i._t); i._t = setTimeout(() => { MAN.q = i.value; const pos = i.selectionStart; vistaManuale().then(() => { const n = $('#cercaMan2'); n.focus(); n.setSelectionRange(pos, pos); }); }, 250); };
}
window.MAN = MAN; window.vistaManuale = vistaManuale;
window.cercaManuale = q => { MAN.q = q; vistaManuale(); };
function risultatiManuale(q) {
  const parole = normal(q).split(/\s+/).filter(Boolean);
  const ok = s => { const n = normal(s); return parole.every(w => n.includes(w)); };
  let html = '';
  // 1. argomenti e sottosezioni
  const arg = [];
  MAN.s.argomenti.forEach((a, i) => {
    if (ok(a.titolo)) arg.push({ i, t: a.titolo, p: a.da, cap: a.cap });
    a.sub.forEach(([s, p]) => { if (ok(s)) arg.push({ i, t: s, p, cap: a.titolo }); });
  });
  if (arg.length) html += `<div class="sezione">Argomenti (${arg.length})</div>` + arg.slice(0, 25).map(r =>
    `<div class="arg card" style="margin-bottom:6px" onclick="apriArgomento(${r.i},${r.p})"><span><b>${esc(r.t)}</b><br><small style="color:var(--grigio)">${esc(r.cap)}</small></span><small>P. ${Math.max(1, stampata(r.p))}</small></div>`).join('');
  // 2. indice analitico del manuale
  const idx = MAN.s.indice.filter(v => ok(v.voce));
  if (idx.length) html += `<div class="sezione">Indice del manuale (${idx.length})</div><div class="card" style="padding:4px 12px">` + idx.slice(0, 30).map(v =>
    `<div class="riga"><span>${esc(v.voce)}</span><span>${v.pag.map(n => `<button class="btn piccolo" onclick="apriPagina(${pdfDa(n)})">P. ${n}</button>`).join(' ')}</span></div>`).join('') + '</div>';
  // 3. testo delle pagine
  if (!MAN.testo) html += '<div class="vuoto">Ricerca nel testo in caricamento…</div>';
  else {
    const pag = [];
    MAN.testo.forEach((t, i) => { if (i < 369 && parole.every(w => t.includes(w))) pag.push(i + 1); });
    html += `<div class="sezione">Pagine che contengono "${esc(q)}" (${pag.length})</div>` + pag.slice(0, 40).map(p => {
      const orig = MAN.testoOrig[p - 1], pos = MAN.testo[p - 1].indexOf(parole[0]);
      let sn = orig.slice(Math.max(0, pos - 60), pos + 110);
      sn = esc(sn); parole.forEach(w => { sn = sn.replace(new RegExp('(' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'gi'), '<mark>$1</mark>'); });
      const a = argomentoDi(p);
      return `<div class="man" style="border-left-color:#999" onclick="apriPagina(${p})"><div class="testa"><b>${a ? esc(a.titolo) : ''}</b><small>P. ${Math.max(1, stampata(p))}</small></div><small>…${sn}…</small></div>`;
    }).join('') || '<div class="vuoto">Nessuna pagina trovata</div>';
  }
  return html;
}
window.apriPagina = p => { const a = argomentoDi(p); apriArgomento(MAN.s.argomenti.indexOf(a), p); };
window.apriArgomento = async (i, pagina) => {
  await caricaManuale();
  const a = MAN.s.argomenti[i], prec = MAN.s.argomenti[i - 1], succ = MAN.s.argomenti[i + 1];
  let pagine = ''; for (let p = a.da; p <= a.a; p++) pagine += htmlPagina(p);
  apriFoglio(a.titolo, `
    <small style="color:var(--grigio)">${esc(a.cap)} · P. ${Math.max(1, stampata(a.da))}${a.a > a.da ? '–' + stampata(a.a) : ''} · tocca una pagina per ingrandirla</small>
    ${a.sub.length ? `<div class="chips" style="margin-top:8px;flex-wrap:wrap">${a.sub.map(([s, p]) => `<span class="chip" onclick="document.getElementById('pag${p}').scrollIntoView({behavior:'smooth'})">${esc(s)}</span>`).join('')}</div>` : ''}
    <div style="margin-top:8px">${pagine}</div>
    <div class="azioni" style="justify-content:space-between">${prec ? `<button class="btn piccolo" onclick="apriArgomento(${i - 1})">◀ ${esc(prec.titolo.slice(0, 22))}</button>` : '<span></span>'}${succ ? `<button class="btn piccolo" onclick="apriArgomento(${i + 1})">${esc(succ.titolo.slice(0, 22))} ▶</button>` : ''}</div>`);
  if (pagina && pagina !== a.da) setTimeout(() => { const el = document.getElementById('pag' + pagina); if (el) el.scrollIntoView(); }, 50);
};
window.zoomPagina = p => {
  const d = document.createElement('div'); d.className = 'visore zoom';
  d.innerHTML = `<div class="zoom-box">${htmlPagina(p).replace(/onclick="[^"]*"/, '')}</div><button>✕</button><div class="zoom-nav"><span onclick="event.stopPropagation();this.closest('.visore').remove();zoomPagina(${p - 1})">◀</span><span>P. ${stampata(p)}</span><span onclick="event.stopPropagation();this.closest('.visore').remove();zoomPagina(${p + 1})">▶</span></div>`;
  d.querySelector('button').onclick = () => d.remove();
  document.body.appendChild(d);
};
window.scaricaManuale = async () => {
  try {
    const c = await caches.open(CACHE_MAN);
    const n = Math.ceil(MAN.s.pagine / PER_STRISCIA);
    const files = ['manuale/struttura.json', 'manuale/testo.json', ...Array.from({ length: n }, (_, k) => `manuale/s${String(k + 1).padStart(2, '0')}.jpg`)];
    for (let k = 0; k < files.length; k++) { avviso(`Salvataggio manuale ${k + 1}/${files.length}…`); if (!(await c.match(files[k]))) await c.add(files[k]); }
    avviso('✓ Manuale salvato: funziona anche senza internet');
  } catch (e) { avviso('Salvataggio non riuscito: riprova con internet'); }
};

window.manualeSu = async t => { await caricaManuale(); const i = MAN.s.argomenti.findIndex(a => a.titolo.startsWith(t)); vaiA('manuale'); if (i >= 0) apriArgomento(i); };
// ---------- impostazioni ----------
$('#btnMenu').onclick = async () => {
  let spazio = '';
  if (navigator.storage && navigator.storage.estimate) { const e = await navigator.storage.estimate(); spazio = `Spazio usato: ${(e.usage / 1048576).toFixed(1)} MB`; }
  apriFoglio('Impostazioni', `
  <div class="card"><h3>Copia di sicurezza</h3>
  <small>Tutto (dati, foto e PDF) è salvato <b>solo in questo telefono</b>. Fai ogni tanto una copia e conservala su OneDrive, sulla mail o sul PC: se cambi o perdi il telefono, la reimporti e ritrovi tutto.<br>
  ${S.ultimoBackup ? 'Ultima copia: ' + dataF(S.ultimoBackup) : '<b style="color:var(--rosso)">Nessuna copia fatta finora</b>'} · ${spazio}</small>
  <div class="azioni"><button class="btn primario" onclick="esporta()">💾 Salva su OneDrive</button><button class="btn" onclick="importa(false)">⬆️ Ripristina copia</button></div>
  <div class="riga" style="margin-top:10px"><div><b>Avviso a fine sessione</b><small>Quando chiudi l'app dopo aver inserito dati, ti arriva una notifica per salvare la copia.</small></div>${'Notification' in window && Notification.permission === 'granted' ? '<span class="badge">attivo</span>' : '<button class="btn piccolo primario" onclick="attivaAvviso()">🔔 Attiva</button>'}</div></div>
  <div class="card"><h3>Installa sul telefono</h3><small><b>Android (Chrome):</b> menu ⋮ → "Installa app" / "Aggiungi a schermata Home".<br><b>iPhone (Safari):</b> Condividi → "Aggiungi alla schermata Home".</small></div>`);
};

if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js');
avvio();
