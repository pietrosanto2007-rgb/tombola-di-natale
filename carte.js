"use strict";
/* Cartelle vere: lettura da foto, inserimento a mano, archivio che resta da un anno all'altro */

let ARCH = {cartelle:{}};
// foto, telecomando e archivio su disco esistono solo aprendo la tombola dal Mac
const SUL_MAC = ["localhost", "127.0.0.1"].includes(location.hostname);
if (!SUL_MAC) ["daFoto", "bTelefono", "bTelefono2"].forEach(id => document.getElementById(id).hidden = true);
const INTESTA = {"X-Tombola":"1"};
async function caricaArchivio() {
  let locale = null;
  try { locale = JSON.parse(localStorage.getItem("tombola-archivio")); } catch {}
  try {
    const r = await fetch("/api/archivio", {headers:INTESTA});
    if (r.ok) { const d = await r.json(); if (d.cartelle) locale = d; }
  } catch {}
  if (locale?.cartelle) ARCH = locale;
}
async function salvaArchivio() {
  try { localStorage.setItem("tombola-archivio", JSON.stringify(ARCH)); } catch {}
  try { const r = await fetch("/api/archivio", {method:"POST", headers:INTESTA, body:JSON.stringify(ARCH)}); return r.ok; } catch { return false; }
}

const colonna = n => n === 90 ? 8 : Math.floor(n / 10);
const numeriIn = t => (t.match(/\d+/g) || []).map(Number);
// da tre righe di numeri alla griglia 3x9, con i controlli di una vera cartella
function griglia(righe) {
  const g = righe.map(() => Array(9).fill(0)), errori = [], visti = new Set();
  righe.forEach((r, i) => {
    if (r.length !== 5) errori.push(`riga ${i+1}: servono 5 numeri (ora ${r.length})`);
    r.forEach(n => {
      if (n < 1 || n > 90) return errori.push(`${n} non esiste`);
      if (visti.has(n)) return errori.push(`${n} è ripetuto`);
      visti.add(n);
      if (g[i][colonna(n)]) errori.push(`riga ${i+1}: ${g[i][colonna(n)]} e ${n} stanno nella stessa colonna`);
      g[i][colonna(n)] = n;
    });
  });
  return {g, errori};
}

/* ---------- aggiungere una cartella salvata alla partita ---------- */
function aggiungiAllaPartita(num, nome) {
  const salvata = ARCH.cartelle[num];
  let g = S.giocatori.find(x => x.nome.toLowerCase() === nome.toLowerCase());
  if (!g) S.giocatori.push(g = {id:1 + Math.max(0, ...S.giocatori.map(x => x.id)), nome});
  S.cartelle = S.cartelle.filter(c => c.id !== "L" + num);
  S.cartelle.push({id:"L" + num, num, g:g.id, griglia:salvata.griglia, mia:true});
  salvata.proprietario = nome;
}

/* ---------- finestra di modifica ---------- */
let coda = [];
function apriEditor(dati = {}) {
  const salvata = dati.num && ARCH.cartelle[dati.num];
  const righe = dati.righe || (salvata ? salvata.griglia.map(r => r.filter(Boolean)) : [[],[],[]]);
  $("eNum").value = dati.num || "";
  $("eNome").value = dati.nome || salvata?.proprietario || "";
  [0,1,2].forEach(i => $("eR"+i).value = (righe[i] || []).join(" "));
  $("eNota").textContent = dati.nota || "";
  $("nomi").innerHTML = [...new Set([...S.giocatori.map(g => g.nome), ...Object.values(ARCH.cartelle).map(c => c.proprietario).filter(Boolean)])].map(n => `<option value="${esc(n)}">`).join("");
  $("editor").classList.add("attivo");
  anteprimaEditor();
}
function anteprimaEditor() {
  const {g, errori} = griglia([0,1,2].map(i => numeriIn($("eR"+i).value)));
  $("eGriglia").innerHTML = `<div class="cartella"><table>${g.map(r => `<tr>${r.map(n => `<td>${n || ""}</td>`).join("")}</tr>`).join("")}</table></div>`;
  $("eErrori").textContent = errori.slice(0, 3).join(" · ");
  return {g, errori};
}
function prossimaInCoda() {
  $("editor").classList.remove("attivo");
  if (coda.length) apriEditor(coda.shift());
}
$("eR0").oninput = $("eR1").oninput = $("eR2").oninput = anteprimaEditor;
$("eNum").onchange = () => {
  const s = ARCH.cartelle[+$("eNum").value];
  if (!s) return;
  // numero già in archivio e campi vuoti: richiama la cartella salvata
  if ([0,1,2].every(i => !$("eR"+i).value.trim())) apriEditor({num:+$("eNum").value});
  else $("eNota").textContent = "Attenzione: questo numero è già in archivio, salvando lo sostituisci.";
};
$("eSalva").onclick = async () => {
  const num = +$("eNum").value, nome = $("eNome").value.trim(), {g, errori} = anteprimaEditor();
  if (!Number.isInteger(num) || num < 1) return $("eErrori").textContent = "Scrivete il numero della cartella.";
  if (errori.length) return;
  const prima = ARCH.cartelle[num];
  if (prima && JSON.stringify(prima.griglia) !== JSON.stringify(g) && !confirm(`La cartella n. ${num} è già salvata con numeri diversi. La sostituisco?`)) return;
  if (nome && !puoModificare()) return;
  ARCH.cartelle[num] = {griglia:g, proprietario:nome || prima?.proprietario || ""};
  if (nome) aggiungiAllaPartita(num, nome);
  else S.cartelle.filter(c => c.id === "L" + num).forEach(c => c.griglia = g);
  salva(); disegnaSetup();
  if (!await salvaArchivio() && SUL_MAC) alert("Salvata solo nel browser: aprite la tombola con «Avvia Tombola» per conservarla sul Mac.");
  prossimaInCoda();
};
$("eSalta").onclick = prossimaInCoda;
$("aMano").onclick = () => { coda = []; apriEditor(); };

/* ---------- le mie cartelle ---------- */
function disegnaArchivio() {
  const cerca = $("cerca").value.trim().toLowerCase();
  const voci = Object.entries(ARCH.cartelle).filter(([n, c]) => !cerca || n === cerca || c.proprietario.toLowerCase().includes(cerca));
  $("listaArchivio").innerHTML = voci.map(([n, c]) => {
    const dentro = S.cartelle.find(x => x.id === "L" + n);
    return `<div class="voce" data-num="${n}"><b>n. ${n}</b>
      <span class="nums">${c.griglia.map(r => r.filter(Boolean).join(" ")).join(" | ")}</span>
      <input value="${esc(dentro ? nomeDi(dentro.g) : c.proprietario)}" placeholder="Di chi è?" maxlength="18" aria-label="Proprietario cartella ${n}">
      <button class="btn ${dentro ? "" : "oro"}" data-fai="${dentro ? "togli" : "metti"}">${dentro ? "✔ In gioco – togli" : "Metti in gioco"}</button>
      <button class="btn" data-fai="modifica" title="Modifica">✏️</button>
      <button class="btn" data-fai="elimina" title="Elimina">🗑</button></div>`;
  }).join("") || "<p>Nessuna cartella salvata. Usate «Da foto» o «A mano».</p>";
}
$("archivio").onclick = async e => {
  const fai = e.target.dataset.fai;
  if (!fai) return;
  const voce = e.target.closest(".voce"), num = +voce.dataset.num;
  if (fai === "modifica") { $("archivio").classList.remove("attivo"); coda = []; return apriEditor({num}); }
  if (fai === "elimina") {
    if (!confirm(`Elimino per sempre la cartella n. ${num} dall'archivio?`) || !puoModificare()) return;
    delete ARCH.cartelle[num]; S.cartelle = S.cartelle.filter(c => c.id !== "L" + num);
  } else {
    const nome = voce.querySelector("input").value.trim();
    if (fai === "metti" && !nome) return voce.querySelector("input").focus();
    if (!puoModificare()) return;
    if (fai === "metti") aggiungiAllaPartita(num, nome);
    else S.cartelle = S.cartelle.filter(c => c.id !== "L" + num);
  }
  salva(); disegnaSetup(); disegnaArchivio(); await salvaArchivio();
};
$("mie").onclick = () => { $("cerca").value = ""; disegnaArchivio(); $("archivio").classList.add("attivo"); };
$("cerca").oninput = disegnaArchivio;
$("archivioChiudi").onclick = () => $("archivio").classList.remove("attivo");

/* ---------- lettura dalla foto ---------- */
const tela = $("tela"), tx = tela.getContext("2d");
let foto = null, fileFoto = null, riquadro = null, trascino = null;
$("daFoto").onclick = () => $("fileFoto").click();
$("fileFoto").onchange = () => {
  fileFoto = $("fileFoto").files[0];
  $("fileFoto").value = "";
  if (!fileFoto) return;
  foto = null; riquadro = null; $("fStato").textContent = "";
  $("fotoFin").classList.add("attivo");
  const img = new Image();
  img.onload = () => {
    const k = Math.min(1, 3000 / Math.max(img.naturalWidth, img.naturalHeight));
    foto = document.createElement("canvas");
    foto.width = Math.round(img.naturalWidth * k); foto.height = Math.round(img.naturalHeight * k);
    foto.getContext("2d").drawImage(img, 0, 0, foto.width, foto.height);
    tela.width = foto.width; tela.height = foto.height; tela.hidden = false; disegnaTela();
    URL.revokeObjectURL(img.src);
  };
  // formati che il browser non mostra (es. HEIC): si legge direttamente il file
  img.onerror = () => { tela.hidden = true; leggi(fileFoto); };
  img.src = URL.createObjectURL(fileFoto);
};
function disegnaTela() {
  tx.drawImage(foto, 0, 0);
  if (!riquadro) return;
  tx.lineWidth = Math.max(4, foto.width / 200); tx.strokeStyle = "#f5c542"; tx.setLineDash([20, 10]);
  tx.strokeRect(riquadro.x, riquadro.y, riquadro.w, riquadro.h);
}
const punto = e => { const r = tela.getBoundingClientRect(); return {x:(e.clientX - r.left) * tela.width / r.width, y:(e.clientY - r.top) * tela.height / r.height}; };
tela.onpointerdown = e => { trascino = punto(e); riquadro = null; tela.setPointerCapture(e.pointerId); disegnaTela(); };
tela.onpointermove = e => {
  if (!trascino) return;
  const p = punto(e);
  riquadro = {x:Math.min(p.x, trascino.x), y:Math.min(p.y, trascino.y), w:Math.abs(p.x - trascino.x), h:Math.abs(p.y - trascino.y)};
  disegnaTela();
};
tela.onpointerup = () => { trascino = null; if (riquadro && (riquadro.w < 40 || riquadro.h < 40)) { riquadro = null; disegnaTela(); } };
$("fLeggi").onclick = () => {
  // senza riquadro si legge il file originale, alla massima qualità
  if (!foto || !riquadro) return fileFoto && leggi(fileFoto);
  const r = riquadro;
  const c = document.createElement("canvas");
  c.width = Math.round(r.w); c.height = Math.round(r.h);
  c.getContext("2d").drawImage(foto, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height);
  c.toBlob(b => leggi(b), "image/jpeg", .97);
};
$("fChiudi").onclick = () => $("fotoFin").classList.remove("attivo");

async function leggi(dati) {
  $("fStato").textContent = "Sto leggendo i numeri…";
  let testi;
  try {
    const r = await fetch("/api/ocr", {method:"POST", headers:INTESTA, body:dati});
    if (!r.ok) throw 0;
    testi = await r.json();
  } catch {
    return $("fStato").textContent = "Lettura non riuscita. Aprite la tombola con «Avvia Tombola», oppure inserite i numeri a mano.";
  }
  const trovate = analizza(testi);
  if (!trovate.length) return $("fStato").textContent = "Non ho trovato numeri: fate una foto più vicina e dritta, o inserite a mano.";
  $("fStato").textContent = "";
  $("fotoFin").classList.remove("attivo");
  coda = trovate.map((t, i) => ({...t, nota:`${trovate.length > 1 ? `Cartella ${i+1} di ${trovate.length}. ` : ""}Controllate i numeri con la cartella vera e correggete se serve.`}));
  apriEditor(coda.shift());
}

const mediana = a => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
// su una cartella le colonne crescono da sinistra a destra: scarta i numeri estranei finiti nella stessa riga
function inOrdine(nums) {
  const fila = nums.slice().sort((a, b) => a.u - b.u).map(t => t.n), catene = [];
  fila.forEach((n, i) => {
    let prima = [];
    for (let j = 0; j < i; j++) if (colonna(fila[j]) < colonna(n) && catene[j].length > prima.length) prima = catene[j];
    catene[i] = [...prima, n];
  });
  return catene.reduce((a, b) => b.length > a.length ? b : a, []).slice(0, 5);
}
// raggruppa i numeri letti in cartelle di 3 righe
function analizza(testi) {
  const intest = /\bN\s*[.,°º]\s*(\d{1,3})\b/i;
  const titoli = testi.filter(t => intest.test(t.riga));
  let p = testi.filter(t => !intest.test(t.riga) && /^\d{1,2}$/.test(t.t) && +t.t >= 1 && +t.t <= 90).map(t => ({...t, n:+t.t}));
  if (!p.length) return [];
  const ang = mediana(p.map(t => t.a)), cos = Math.cos(ang), sin = Math.sin(ang);
  const ruota = t => ({...t, u:t.x * cos + t.y * sin, v:-t.x * sin + t.y * cos});
  const h = mediana(p.map(t => t.h));
  p = p.filter(t => t.h > h * .65 && t.h < h * 1.5).map(ruota);
  // gruppi di numeri vicini = cartelle diverse nella stessa foto
  const gruppo = p.map((_, i) => i), radice = i => gruppo[i] === i ? i : (gruppo[i] = radice(gruppo[i]));
  p.forEach((a, i) => p.forEach((b, j) => { if (Math.abs(a.u - b.u) < h * 7 && Math.abs(a.v - b.v) < h * 2.6) gruppo[radice(i)] = radice(j); }));
  const gruppi = {};
  p.forEach((t, i) => (gruppi[radice(i)] ||= []).push(t));
  let scelti = Object.values(gruppi).filter(g => g.length >= 9);
  if (!scelti.length) scelti = [p];
  return scelti.map(g => {
    const righe = [];
    g.sort((a, b) => a.v - b.v).forEach(t => {
      const r = righe.at(-1);
      if (r && t.v - r.v < h * .8) { r.nums.push(t); r.v = r.nums.reduce((s, x) => s + x.v, 0) / r.nums.length; }
      else righe.push({v:t.v, nums:[t]});
    });
    // le 3 righe consecutive con più numeri (scarta scritte sopra e sotto)
    let inizio = 0, meglio = -1;
    for (let i = 0; i <= Math.max(0, righe.length - 3); i++) {
      const f = righe.slice(i, i+3);
      let q = f.reduce((s, r) => s + Math.min(5, r.nums.length), 0);
      // a parità di numeri vincono tre righe equidistanti e compatte, come su una cartella
      if (f.length === 3) q -= Math.abs((f[2].v - f[1].v) - (f[1].v - f[0].v)) / h * 1.5 + (f[2].v - f[0].v) / h * .2;
      if (q > meglio) { meglio = q; inizio = i; }
    }
    const tre = righe.slice(inizio, inizio + 3);
    const cu = tre.flatMap(r => r.nums).reduce((s, t, _, a) => s + t.u / a.length, 0), cv = tre[0].v;
    // il numero stampato "N. 40" più vicino sopra la cartella
    const titolo = titoli.map(ruota).filter(t => t.v < cv).sort((a, b) => Math.hypot(a.u - cu, a.v - cv) - Math.hypot(b.u - cu, b.v - cv))[0];
    return {num:titolo ? +titolo.riga.match(intest)[1] : "", righe:[0,1,2].map(i => inOrdine(tre[i]?.nums || [])), ordine:cv * 1e4 + cu};
  }).sort((a, b) => a.ordine - b.ordine);
}

caricaArchivio().then(disegnaSetup);
