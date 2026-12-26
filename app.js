"use strict";
const $ = id => document.getElementById(id);
const PREZZO = 1;
const LIVELLI = {ambo:["Ambo",2], terno:["Terno",3], quaterna:["Quaterna",4], cinquina:["Cinquina",5], tombola:["Tombola",15], tombolino:["Tombolino",15]};
const CHIAVE = "tombola-natale-v1";

/* ---------- stato salvato ---------- */
const base = () => ({
  giocatori:[], cartelle:[], prossima:1,
  perc:{ambo:10, terno:15, quaterna:20, cinquina:20, tombola:35, tombolino:10},
  opz:{modo:"app", annuncio:"fine", intervallo:6, presenza:15, fuoco:true, microfono:false, effetti:true, tombolino:false, manuale:false},
  partita:null
});
let S = base();
try { const s = JSON.parse(localStorage.getItem(CHIAVE)); if (s) S = {...S, ...s, opz:{...S.opz, ...s.opz}, perc:{...S.perc, ...s.perc}}; } catch {}
const salva = () => { try { localStorage.setItem(CHIAVE, JSON.stringify(S)); } catch {} };
const esc = t => t.replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const euro = v => (Number.isInteger(v) ? v : v.toFixed(2).replace(".", ",")) + " €";
const caso = n => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; };
const mescola = a => { for (let i = a.length - 1; i > 0; i--) { const j = caso(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/* ---------- cartelle: 3x9, 5 numeri per riga, ogni colonna 1-3 numeri ---------- */
function creaCartella() {
  let pos;
  do {
    pos = [0,1,2].map(() => mescola([0,1,2,3,4,5,6,7,8]).slice(0,5));
  } while (new Set(pos.flat()).size < 9);
  const g = [0,1,2].map(() => Array(9).fill(0));
  for (let c = 0; c < 9; c++) {
    const righe = [0,1,2].filter(r => pos[r].includes(c));
    const min = c === 0 ? 1 : c * 10, max = c === 8 ? 90 : c * 10 + 9;
    const nums = mescola(Array.from({length:max-min+1}, (_, i) => min + i)).slice(0, righe.length).sort((a,b) => a-b);
    righe.forEach((r, i) => g[r][c] = nums[i]);
  }
  return g;
}
const htmlCartella = c => `<div class="cartella"><header><span>🎄 ${esc(nomeDi(c.g))}</span><span>Cartella n. ${c.num ?? c.id} · 1 €</span></header><table>${
  c.griglia.map(r => `<tr>${r.map(n => `<td>${n || ""}</td>`).join("")}</tr>`).join("")}</table></div>`;
const nomeDi = id => S.giocatori.find(g => g.id === id)?.nome || "?";

/* ---------- montepremi ---------- */
const livelliAttivi = () => Object.keys(LIVELLI).filter(k => k !== "tombolino" || S.opz.tombolino);
const sommaPerc = () => livelliAttivi().reduce((s, k) => s + S.perc[k], 0);
function premi(totale) {
  // ogni premio arrotondato ai 50 centesimi, il resto va alla tombola: si distribuisce tutto l'incasso
  const somma = sommaPerc() || 1, p = {};
  livelliAttivi().forEach(k => p[k] = Math.floor(totale * S.perc[k] / somma * 2) / 2);
  p.tombola += Math.round((totale - Object.values(p).reduce((a,b) => a+b, 0)) * 100) / 100;
  return p;
}
const incasso = () => S.cartelle.length * PREZZO;

/* ---------- preparazione ---------- */
function disegnaSetup() {
  $("giocatori").innerHTML = S.giocatori.map(g => {
    const n = S.cartelle.filter(c => c.g === g.id).length;
    return `<li><span><b>${esc(g.nome)}</b></span>${n} cartell${n === 1 ? "a" : "e"} · ${euro(n*PREZZO)}<button data-via="${g.id}" title="Togli ${esc(g.nome)}">✖</button></li>`;
  }).join("") || "<li><span>Aggiungete chi compra le cartelle</span></li>";
  $("nCartelle").textContent = S.cartelle.length;
  $("totale").textContent = euro(incasso());
  const p = premi(incasso());
  $("premiSetup").innerHTML = livelliAttivi().map(k =>
    `<tr><td>${LIVELLI[k][0]}</td><td><input type="number" min="0" max="100" value="${S.perc[k]}" data-perc="${k}" aria-label="Percentuale ${k}"> %</td><td>${euro(p[k])}</td></tr>`).join("");
  const s = sommaPerc();
  $("avvisoPerc").textContent = s === 100 ? "" : `Le percentuali fanno ${s}%: le adatto in proporzione.`;
  $("vediRecap").hidden = !S.ultimo;
  $("riprendiPartita").hidden = !(S.partita && S.partita.usciti.length);
}
$("formGiocatore").onsubmit = e => {
  e.preventDefault();
  const nome = $("nome").value.trim(), n = Math.min(60, Math.max(1, parseInt($("quante").value) || 1));
  if (!nome) return;
  if (!puoModificare()) return;
  let g = S.giocatori.find(x => x.nome.toLowerCase() === nome.toLowerCase());
  if (!g) S.giocatori.push(g = {id:1 + Math.max(0, ...S.giocatori.map(x => x.id)), nome});
  for (let i = 0; i < n; i++) S.cartelle.push({id:S.prossima++, g:g.id, griglia:creaCartella()});
  $("nome").value = ""; $("nome").focus(); salva(); disegnaSetup();
};
// cambiare i giocatori a metà partita falserebbe premi e vincite
function puoModificare() {
  if (!S.partita || !S.partita.usciti.length) return true;
  if (!confirm("C'è una partita in corso. Cambiando i giocatori viene cancellata. Procedo?")) return false;
  S.partita = null; return true;
}
$("giocatori").onclick = e => {
  const id = +e.target.dataset.via;
  if (!id || !puoModificare()) return;
  S.giocatori = S.giocatori.filter(g => g.id !== id);
  S.cartelle = S.cartelle.filter(c => c.g !== id);
  if (!S.cartelle.length) S.prossima = 1;
  salva(); disegnaSetup();
};
$("premiSetup").onchange = e => {
  const k = e.target.dataset.perc;
  if (k) { S.perc[k] = Math.max(0, +e.target.value || 0); salva(); disegnaSetup(); }
};
const campi = {manuale:"manuale", annuncio:"annuncio", modo:"modo", intervallo:"intervallo", presenza:"presenza", fuoco:"fuoco", microfono:"microfono", effetti:"effetti", tombolino:"tombolino"};
for (const [id, k] of Object.entries(campi)) {
  const el = $(id), box = el.type === "checkbox";
  if (box) el.checked = S.opz[k]; else el.value = S.opz[k];
  el.oninput = () => {
    S.opz[k] = box ? el.checked : (k === "modo" || k === "annuncio" ? el.value : +el.value);
    $("vIntervallo").textContent = S.opz.intervallo + " secondi";
    salva(); disegnaSetup();
  };
}
$("vIntervallo").textContent = S.opz.intervallo + " secondi";

function mostraCartelle() {
  $("listaCartelle").innerHTML = S.cartelle.map(htmlCartella).join("") || "<p>Prima aggiungete i giocatori.</p>";
  apri("anteprima");
}
function stampa() {
  const daStampare = S.cartelle.filter(c => !c.mia);
  if (!daStampare.length) return alert("Non ci sono cartelle dell'app da stampare: aggiungete un nome e il numero di cartelle.");
  $("stampaArea").innerHTML = daStampare.map(htmlCartella).join("");
  window.print();
}
$("mostra").onclick = mostraCartelle;
$("stampa").onclick = $("bStampa2").onclick = stampa;
$("bChiudiAnt").onclick = () => chiudi("anteprima");

/* ---------- audio ---------- */
let ac, voceInCorso = null, parlando = false, fineVoce = 0;
function nota(f, dopo=0, dur=.18, vol=.12, tipo="sine") {
  if (!S.opz.effetti) return;
  ac ||= new AudioContext();
  const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + dopo;
  o.type = tipo; o.frequency.value = f;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur);
}
const rullo = () => { for (let i = 0; i < 16; i++) nota(180 + caso(500), i*.08, .06, .05, "triangle"); };
const campanella = () => [1318,1760,2637].forEach((f,i) => nota(f, i*.07, .7, .09));
// Jingle Bells (tema popolare del 1857)
const jingle = () => [[659,0],[659,.2],[659,.4],[659,.8],[659,1],[659,1.2],[659,1.6],[784,1.8],[523,2.0],[587,2.2],[659,2.4]].forEach(([f,t]) => nota(f, t, .35, .14, "triangle"));

function zittisci() {
  if (voceInCorso) { voceInCorso.ferma(); voceInCorso = null; }
  parlando = false;
}
// legge un file audio/ID.mp3; se manca usa la voce italiana del computer
function parla(id, testo) {
  zittisci();
  return new Promise(ok => {
    let finito = false;
    const fine = () => { if (finito) return; finito = true; clearTimeout(limite); if (voceInCorso === io) { voceInCorso = null; parlando = false; fineVoce = Date.now(); } ok(); };
    const audio = new Audio(`audio/${id}.mp3`);
    const io = {ferma(){ audio.pause(); speechSynthesis.cancel(); fine(); }};
    const limite = setTimeout(fine, 20000);
    voceInCorso = io; parlando = true;
    let ripiego = false;
    const sintesi = () => {
      if (ripiego || finito) return; ripiego = true;
      const u = new SpeechSynthesisUtterance(testo);
      u.lang = "it-IT"; u.rate = .95;
      const voci = speechSynthesis.getVoices().filter(v => v.lang.startsWith("it"));
      u.voice = voci.find(v => /natural|premium|enhanced|migliorata|google/i.test(v.name)) || voci[0] || null;
      u.onend = u.onerror = fine;
      speechSynthesis.speak(u);
    };
    audio.onended = fine; audio.onerror = sintesi;
    audio.play().catch(sintesi);
  });
}
const testoNumero = n => `${FRASI[n-1][0]}! ${FRASI[n-1][2]} ${FRASI[n-1][0]}!`;
const dici = k => parla(k, EXTRA[k]);
$("provaVoce").onclick = () => dici("benvenuto");

/* ---------- finestre ---------- */
const apri = id => $(id).classList.add("attivo");
const chiudi = id => $(id).classList.remove("attivo");
const aperta = id => $(id).classList.contains("attivo");
function mostraSchermata(id) {
  document.querySelectorAll(".schermata").forEach(s => s.classList.toggle("attiva", s.id === id));
}

/* ---------- partita ---------- */
let auto = false, occupato = false, timer = null, generazione = 0;
const P = () => S.partita;
const livelloOra = () => livelliAttivi().find(k => !P().vinte.some(v => v.liv === k));

function disegnaTabellone() {
  $("tabellone").innerHTML = Array.from({length:90}, (_, i) => `<div class="cella" id="c${i+1}">${i+1}</div>`).join("");
  P().usciti.forEach(n => $("c"+n).classList.add("uscito"));
  const u = P().usciti.at(-1);
  if (u) { $("c"+u).classList.add("ultimo"); scriviNumero(u); }
  else { $("numero").textContent = "🎄"; $("smorfia").textContent = "Buon Natale!"; $("frase").textContent = "Premete Play per estrarre il primo numero"; }
  disegnaUltimi(); disegnaPremi();
}
function scriviNumero(n) {
  $("numero").textContent = n;
  $("smorfia").textContent = FRASI[n-1][1];
  $("frase").textContent = FRASI[n-1][2];
}
const disegnaUltimi = () => $("ultimi").innerHTML = P().usciti.slice(-7, -1).reverse().map(n => `<span>${n}</span>`).join("");
function disegnaPremi() {
  const p = premi(incasso()), muta = silenziosa(), ora = muta ? null : livelloOra();
  $("monte").textContent = euro(incasso());
  $("premi").innerHTML = livelliAttivi().map(k => {
    const v = muta ? null : P().vinte.find(x => x.liv === k);
    return `<div class="premio ${v ? "preso" : k === ora ? "ora" : ""}">${LIVELLI[k][0]}<b>${euro(p[k])}</b><small>${v ? "✔ " + esc(v.nomi.join(", ")) : ""}</small></div>`;
  }).join("");
  $("vicini").textContent = avvisoVicini(ora);
  $("bAnnulla").hidden = muta || !P().vinte.length;
  $("bVinto").hidden = muta;
  $("stato").textContent = `${P().usciti.length}/90` + (ascolto ? " · 🎤 in ascolto" : "");
}

const silenziosa = () => S.opz.modo === "app" && S.opz.annuncio === "fine";
// quante caselle ha raggiunto una cartella per il livello in gioco
function punti(c, liv) {
  const usciti = new Set(P().usciti);
  const righe = c.griglia.map(r => r.filter(n => n && usciti.has(n)).length);
  return liv.startsWith("tombol") ? righe[0] + righe[1] + righe[2] : Math.max(...righe);
}
const esclusa = (c, liv) => liv === "tombolino" && P().vinte.find(v => v.liv === "tombola")?.cartelle.includes(c.id);
function avvisoVicini(liv) {
  if (S.opz.modo !== "app" || !liv) return "";
  const nomi = [...new Set(S.cartelle.filter(c => !esclusa(c, liv) && punti(c, liv) === LIVELLI[liv][1] - 1).map(c => nomeDi(c.g)))];
  if (!nomi.length || P().usciti.length < 3) return "";
  return `👀 A un numero da ${LIVELLI[liv][0]}: ${nomi.length > 4 ? nomi.length + " giocatori!" : nomi.join(", ")}`;
}

function nuovaPartita() {
  S.partita = {sacchetto:mescola(Array.from({length:90}, (_, i) => i+1)), usciti:[], vinte:[]};
  salva();
}
function entraInGioco() {
  mostraSchermata("gioco"); disegnaTabellone(); impostaMicrofono();
  document.documentElement.requestFullscreen?.().catch(() => {});
  mantieniAcceso();
}
$("inizia").onclick = async () => {
  if (!S.cartelle.length) { alert("Aggiungete almeno un giocatore (serve per il montepremi)."); return; }
  if (P()?.usciti.length && !confirm("Ricomincio da capo? La partita in corso viene cancellata.")) return;
  nuovaPartita(); entraInGioco();
  const g = generazione;
  auto = true; occupato = true; aggiornaPlay();
  await dici("benvenuto");
  occupato = false;
  if (auto && g === generazione) estrai();
};
$("riprendiPartita").onclick = () => { entraInGioco(); pausa("Partita ritrovata", "Siete al numero " + P().usciti.length + " di 90.", "🎁"); };

function aggiornaPlay() { $("bPlay").textContent = auto ? "⏸ Pausa" : "▶ Play"; }
function fermaTimer() {
  clearTimeout(timer); timer = null;
  const b = $("attesa").firstElementChild; b.style.transition = "none"; b.style.width = "0";
}
function programma() {
  fermaTimer();
  if (!auto || S.opz.manuale) return;
  const b = $("attesa").firstElementChild;
  b.getBoundingClientRect();
  b.style.transition = `width ${S.opz.intervallo}s linear`; b.style.width = "100%";
  timer = setTimeout(estrai, S.opz.intervallo * 1000);
}
const bloccato = () => ["pausa","vittoria","verifica"].some(aperta);

function pausa(titolo = "In pausa", testo = "", emoji = "⏸️", voce) {
  auto = false; generazione++; fermaTimer(); aggiornaPlay(); zittisci();
  $("pausaTitolo").textContent = titolo; $("pausaTesto").textContent = testo; $("pausaEmoji").textContent = emoji;
  apri("pausa");
  if (voce) dici(voce);
}
function continua() {
  if ($("gioco").classList.contains("attiva") === false) return;
  chiudi("pausa"); chiudi("vittoria"); chiudi("verifica");
  auto = true; aggiornaPlay(); zittisci();
  if (!occupato) programma();
}

async function estrai() {
  if (occupato || bloccato() || !P()) return;
  if (!P().sacchetto.length) return fineGioco();
  fermaTimer(); occupato = true;
  const g = generazione;
  $("pallina").className = "gira"; $("numero").textContent = "?"; urnaVeloce = true;
  rullo();
  await new Promise(r => setTimeout(r, 1400));
  urnaVeloce = false;
  // se qualcuno ha messo in pausa mentre girava, il numero non esce
  if (g !== generazione) { occupato = false; $("pallina").className = ""; const u = P().usciti.at(-1); $("numero").textContent = u || "🎄"; return; }
  const n = P().sacchetto.shift(); P().usciti.push(n); salva();
  const pal = $("pallina"); pal.className = ""; void pal.offsetWidth; pal.className = "esce";
  scriviNumero(n); campanella();
  ["smorfia","frase"].forEach(id => { $(id).classList.remove("nuovo"); void $(id).offsetWidth; $(id).classList.add("nuovo"); });
  disegnaUltimi(); vola(n);
  await new Promise(r => setTimeout(r, 500));
  if (g === generazione) await parla(n, testoNumero(n));
  occupato = false;
  disegnaPremi();
  if (S.opz.modo === "app") {
    const liv = livelloOra();
    const vincenti = liv ? S.cartelle.filter(c => !esclusa(c, liv) && punti(c, liv) >= LIVELLI[liv][1]) : [];
    if (vincenti.length) {
      const nomi = vincenti.map(c => nomeDi(c.g));
      if (!silenziosa()) return assegna(liv, nomi, vincenti);
      // zitta: annota e va avanti; il tabellone non rivela nulla
      registra(liv, nomi, vincenti);
      if (!livelloOra()) return fineGioco();
    }
  }
  if (g !== generazione) { if (auto && !bloccato()) programma(); return; }
  if (!P().sacchetto.length) return fineGioco();
  if (auto && !S.opz.manuale && S.opz.presenza && P().usciti.length % S.opz.presenza === 0)
    return pausa("Ci siete ancora?", "Premete il pulsante e continuiamo.", "🙋", "cisiete");
  programma();
}

function vola(n) {
  const cella = $("c"+n), da = $("pallina").getBoundingClientRect(), a = cella.getBoundingClientRect();
  document.querySelector(".cella.ultimo")?.classList.remove("ultimo");
  const v = document.createElement("div"); v.className = "volante"; v.textContent = n;
  document.body.append(v);
  const x1 = da.left + da.width/2, y1 = da.top + da.height/2, x2 = a.left + a.width/2, y2 = a.top + a.height/2;
  const arrivo = () => {
    v.remove(); cella.classList.add("uscito"); scoppio(x2, y2, 30);
    if (P()?.usciti.at(-1) !== n) return; // nel frattempo ne è uscito un altro
    document.querySelector(".cella.ultimo")?.classList.remove("ultimo"); cella.classList.add("ultimo");
  };
  const anim = v.animate([
    {left:x1+"px", top:y1+"px", transform:"scale(2.2) rotate(0deg)"},
    {left:(x1+x2)/2+"px", top:Math.min(y1,y2) - innerHeight*.15 + "px", transform:"scale(1.8) rotate(360deg)"},
    {left:x2+"px", top:y2+"px", transform:"scale(1) rotate(720deg)"}
  ], {duration:900, delay:600, easing:"ease-in-out", fill:"both"});
  anim.onfinish = arrivo;
}

/* ---------- vincite ---------- */
// annota chi ha vinto, con quale cartella e a che punto della partita
function registra(liv, nomi, cartelle = []) {
  const premio = premi(incasso())[liv];
  // più cartelle vincenti sullo stesso numero: il premio si divide per cartella
  const quota = Math.floor(premio / nomi.length * 100) / 100;
  P().vinte.push({liv, nomi:[...new Set(nomi)], cartelle:cartelle.map(c => c.id), quote:nomi.map(n => [n, quota]),
    dettaglio:cartelle.map(c => c.num ?? c.id), estrazione:P().usciti.length, numero:P().usciti.at(-1),
    ora:new Date().toLocaleTimeString("it-IT", {hour:"2-digit", minute:"2-digit"})});
  salva();
  return {premio, quota};
}
function assegna(liv, nomi, cartelle = []) {
  auto = false; generazione++; fermaTimer(); aggiornaPlay();
  const {premio, quota} = registra(liv, nomi, cartelle);
  disegnaPremi();
  $("vTitolo").textContent = LIVELLI[liv][0].toUpperCase() + "!";
  const ultimo = !livelloOra();
  $("vCorpo").innerHTML = nomi.map((n, i) => {
    const c = cartelle[i];
    return `<div class="vincitore">🎉 ${esc(n)} vince <b>${euro(quota)}</b></div>` +
      (c ? `<div>Cartella n. ${c.num ?? c.id}</div>${nomi.length <= 2 ? `<div class="mini">${htmlCartella(c)}</div>` : ""}` : "");
  }).join("") + (nomi.length > 1 ? `<p>Premio di ${euro(premio)} diviso in ${nomi.length}</p>` : "");
  $("bOk").textContent = ultimo ? "Vedi il riepilogo" : "▶ Continua la tombola";
  apri("vittoria");
  festa(liv.startsWith("tombol") ? 14000 : 4500); jingle();
  setTimeout(() => { if (aperta("vittoria")) dici(liv); }, 2600);
}
$("bOk").onclick = () => {
  chiudi("vittoria");
  if (!livelloOra() || !P().sacchetto.length) return fineGioco();
  dici("riprendiamo").then(() => {});
  auto = true; aggiornaPlay(); programma();
};
function fineGioco() {
  auto = false; fermaTimer(); aggiornaPlay();
  const tot = {};
  P().vinte.forEach(v => v.quote.forEach(([n, q]) => tot[n] = (tot[n] || 0) + q));
  const quando = P().vinte.map(v => v.quote.map(([n, q], i) => `<tr><td><b>${LIVELLI[v.liv][0]}</b></td><td>${esc(n)}</td><td>${v.dettaglio[i] ? "cartella " + v.dettaglio[i] : ""}</td><td>${euro(q)}</td><td>${v.estrazione}° estratto (il ${v.numero}), ore ${v.ora}</td></tr>`).join("")).join("");
  $("vTitolo").textContent = "Buon Natale!";
  $("vCorpo").innerHTML = `${quando ? `<p>Chi ha vinto cosa, e quando:</p><table class="riepilogo">${quando}</table>` : ""}<p>Ecco quanto consegnare:</p><table class="riepilogo">${
    Object.entries(tot).sort((a,b) => b[1]-a[1]).map(([n, q]) => `<tr><td>${esc(n)}</td><td><b>${euro(Math.round(q*100)/100)}</b></td></tr>`).join("")
    || "<tr><td>Nessun premio assegnato</td></tr>"}</table><p>Incasso totale: ${euro(incasso())}</p>`;
  $("bOk").textContent = "Torna al menu";
  $("bOk").onclick = () => { location.reload(); };
  S.ultimo = $("vCorpo").innerHTML; S.partita = null; salva();
  apri("vittoria"); festa(10000); jingle(); dici("fine");
}

/* ---------- vincite chiamate a voce (cartelle di cartone) ---------- */
function apriVerifica() {
  const liv = P() && livelloOra();
  if (!liv || aperta("vittoria") || aperta("verifica")) return;
  chiudi("pausa");
  auto = false; generazione++; fermaTimer(); aggiornaPlay();
  $("chi").innerHTML = S.giocatori.map(g => `<option>${esc(g.nome)}</option>`).join("");
  const n = LIVELLI[liv][1];
  $("chiedi").textContent = n === 15 ? `${LIVELLI[liv][0]}: scrivete i 15 numeri della cartella` : `${LIVELLI[liv][0]}: scrivete i ${n} numeri della riga`;
  $("numeriVinti").value = ""; $("esito").textContent = "";
  apri("verifica"); dici("controllo");
}
$("bVerifica").onclick = () => {
  const liv = livelloOra(), serve = LIVELLI[liv][1];
  const nums = [...new Set(($("numeriVinti").value.match(/\d+/g) || []).map(Number))];
  if (nums.length !== serve) { $("esito").textContent = `Servono ${serve} numeri diversi.`; return; }
  const mancanti = nums.filter(n => !P().usciti.includes(n));
  if (mancanti.length) { $("esito").textContent = `❌ Non usciti: ${mancanti.join(", ")}`; dici("falso"); return; }
  chiudi("verifica"); assegna(liv, [$("chi").value]);
};
$("numeriVinti").onkeydown = e => { if (e.key === "Enter") $("bVerifica").click(); };
$("bChiudi").onclick = () => { chiudi("verifica"); pausa("In pausa", "Nessuna vincita registrata."); };
$("bAnnulla").onclick = () => {
  const v = P().vinte.at(-1);
  if (!v) return;
  if (!confirm(`Annullo la vincita ${LIVELLI[v.liv][0]} di ${v.nomi.join(", ")}?`)) return;
  P().vinte.pop(); salva(); disegnaPremi();
  pausa("Vincita annullata");
};

/* ---------- comandi ---------- */
$("bRecap").onclick = () => {
  if (!P() || aperta("vittoria")) return;
  pausa();
  if (confirm("Chiudo la partita e mostro il riepilogo?")) { chiudi("pausa"); fineGioco(); }
};
$("vediRecap").onclick = () => {
  $("vTitolo").textContent = "Ultima partita"; $("vCorpo").innerHTML = S.ultimo;
  $("bOk").textContent = "Chiudi"; $("bOk").onclick = () => location.reload();
  apri("vittoria");
};
$("bPlay").onclick = () => auto ? pausa("In pausa", "", "⏸️", "pausa") : continua();
$("bAvanti").onclick = () => { if (!occupato) estrai(); };
$("bRipeti").onclick = () => { const n = P()?.usciti.at(-1); if (n && !occupato) { fermaTimer(); parla(n, testoNumero(n)).then(() => { if (auto && !bloccato() && !occupato) programma(); }); } };
$("bVinto").onclick = apriVerifica;
$("bContinua").onclick = continua;
const schermoIntero = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
$("bSchermo").onclick = schermoIntero;
$("bMenu").onclick = () => { pausa(); chiudi("pausa"); mostraSchermata("setup"); if (ascolto) fermaMicrofono(); disegnaSetup(); };

document.addEventListener("keydown", e => {
  if (!$("gioco").classList.contains("attiva") || /INPUT|SELECT/.test(e.target.tagName)) return;
  if (e.code === "Space" || e.code === "MediaPlayPause") {
    e.preventDefault();
    if (e.repeat) return;
    if (aperta("vittoria")) $("bOk").click(); else if (!aperta("verifica")) $("bPlay").click();
  }
  if (bloccato()) return;
  if (e.code === "ArrowRight" || e.code === "PageDown") $("bAvanti").click();
  if (e.code === "KeyR") $("bRipeti").click();
  if (e.code === "KeyV") { e.preventDefault(); apriVerifica(); }
  if (e.code === "KeyF") schermoIntero();
});
// evita che la barra spaziatrice "clicchi" anche il pulsante rimasto selezionato
document.addEventListener("click", e => e.target.closest("#comandi button, #bContinua")?.blur());

/* ---------- non va avanti se state facendo altro ---------- */
const distratti = () => {
  if (!S.opz.fuoco || !auto || !$("gioco").classList.contains("attiva")) return;
  pausa("Vi aspetto!", "Mi sono fermata perché stavate usando un'altra finestra.", "☕");
};
document.addEventListener("visibilitychange", () => { if (document.hidden) distratti(); });
window.addEventListener("blur", distratti);
async function mantieniAcceso() { try { await navigator.wakeLock?.request("screen"); } catch {} }
document.addEventListener("visibilitychange", () => { if (!document.hidden) mantieniAcceso(); });

/* ---------- comandi vocali ---------- */
const Riconoscimento = window.SpeechRecognition || window.webkitSpeechRecognition;
let orecchio = null, ascolto = false;
function impostaMicrofono() {
  fermaMicrofono();
  if (!S.opz.microfono || !Riconoscimento) return;
  orecchio = new Riconoscimento();
  orecchio.lang = "it-IT"; orecchio.continuous = true;
  orecchio.onresult = e => {
    // ignora quello che sente mentre è l'app a parlare
    if (parlando || Date.now() - fineVoce < 900) return;
    const t = e.results[e.results.length-1][0].transcript.toLowerCase();
    if (/\b(ambo|terno|quaterna|cinquina|tombola|tombolino)\b/.test(t)) {
      if (S.opz.modo === "carta") apriVerifica(); else if (auto) pausa("Ho sentito qualcuno!", "Le vincite le controllo io: premete Continua.", "👂");
    } else if (/\b(stop|pausa|aspetta|fermati|ferma)\b/.test(t)) { if (auto) pausa("In pausa", "", "✋", "pausa"); }
    else if (/\b(continua|riprendi|avanti|vai)\b/.test(t) && aperta("pausa")) continua();
  };
  orecchio.onerror = e => { if (["not-allowed","service-not-allowed","audio-capture"].includes(e.error)) { fermaMicrofono(); $("stato").textContent = "🎤 microfono non disponibile"; } };
  orecchio.onend = () => { if (ascolto) setTimeout(() => { if (ascolto) try { orecchio.start(); } catch {} }, 400); };
  try { orecchio.start(); ascolto = true; } catch {}
}
function fermaMicrofono() { ascolto = false; try { orecchio?.abort(); } catch {} orecchio = null; }

/* ---------- animazioni: neve, fuochi, bussolotto, lucine ---------- */
const neve = $("neve").getContext("2d"), fuochi = $("fuochi").getContext("2d"), urna = $("bussolotto").getContext("2d");
let W, H, urnaVeloce = false, scintille = [], festaFino = 0;
const misura = () => { W = $("neve").width = $("fuochi").width = innerWidth; H = $("neve").height = $("fuochi").height = innerHeight; };
addEventListener("resize", misura); misura();
const fiocchi = Array.from({length:170}, () => ({x:Math.random(), y:Math.random(), r:Math.random()*2.8+.8, v:Math.random()*.0012+.0004, f:Math.random()*7}));
const palline = Array.from({length:24}, (_, i) => ({a:i*.9, d:150+Math.random()*75, v:(Math.random()+.4)*.008*(i%2?1:-1), c:["#d51f3b","#f5c542","#1f9d61","#fff6e0"][i%4]}));
function scoppio(x, y, n = 80) {
  const tinta = Math.random()*360;
  for (let i = 0; i < n; i++) {
    const a = Math.random()*7, v = Math.random()*(n > 40 ? 9 : 5) + 1;
    scintille.push({x, y, vx:Math.cos(a)*v, vy:Math.sin(a)*v, vita:1, c:`hsl(${tinta + Math.random()*50} 95% 65%)`});
  }
}
function festa(ms) {
  festaFino = Date.now() + ms;
  for (let i = 0; i < 160; i++) scintille.push({x:Math.random()*W, y:-Math.random()*H, vx:Math.random()*2-1, vy:Math.random()*3+2, vita:2.5, coriandolo:true, c:`hsl(${Math.random()*360} 90% 60%)`});
}
let prossimoScoppio = 0;
function anima(t) {
  neve.clearRect(0,0,W,H); neve.fillStyle = "rgba(255,255,255,.8)";
  for (const f of fiocchi) {
    f.y = (f.y + f.v) % 1;
    neve.beginPath(); neve.arc(f.x*W + Math.sin(t/900 + f.f)*14, f.y*H, f.r, 0, 7); neve.fill();
  }
  fuochi.clearRect(0,0,W,H);
  if (Date.now() < festaFino && t > prossimoScoppio) { scoppio(Math.random()*W, Math.random()*H*.6); nota(120 + caso(80), 0, .25, .06, "triangle"); prossimoScoppio = t + 380; }
  scintille = scintille.filter(s => s.vita > 0 && s.y < H + 20);
  for (const s of scintille) {
    s.x += s.vx; s.y += s.vy;
    if (s.coriandolo) { s.vita -= .006; if (s.y < 0) s.vita = 2.5; fuochi.fillStyle = s.c; fuochi.fillRect(s.x, s.y, 9, 5 + 7*Math.abs(Math.sin(t/120 + s.x))); }
    else { s.vy += .09; s.vx *= .98; s.vita -= .016; fuochi.globalAlpha = Math.max(0, Math.min(1, s.vita)); fuochi.fillStyle = s.c; fuochi.beginPath(); fuochi.arc(s.x, s.y, 3, 0, 7); fuochi.fill(); fuochi.globalAlpha = 1; }
  }
  urna.clearRect(0,0,520,520);
  urna.lineWidth = 6; urna.strokeStyle = "rgba(245,197,66,.8)";
  urna.beginPath(); urna.arc(260,260,252,0,7); urna.stroke();
  urna.setLineDash([3,22]); urna.lineDashOffset = -t/30; urna.beginPath(); urna.arc(260,260,238,0,7); urna.stroke(); urna.setLineDash([]);
  for (const p of palline) {
    p.a += p.v * (urnaVeloce ? 11 : 1);
    const d = p.d + (urnaVeloce ? Math.sin(t/60 + p.a*5)*22 : 0);
    urna.fillStyle = p.c; urna.beginPath(); urna.arc(260 + Math.cos(p.a)*d, 260 + Math.sin(p.a)*d, 17, 0, 7); urna.fill();
    urna.fillStyle = "rgba(255,255,255,.6)"; urna.beginPath(); urna.arc(255 + Math.cos(p.a)*d, 254 + Math.sin(p.a)*d, 5, 0, 7); urna.fill();
  }
  requestAnimationFrame(anima);
}
requestAnimationFrame(anima);
$("ghirlanda").innerHTML = Array.from({length:48}, (_, i) => `<i style="--c:${["#ff3b5c","#ffd45c","#3ddc84","#5ab0ff"][i%4]};--d:${(i%5)*.3}s"></i>`).join("");
disegnaSetup();
