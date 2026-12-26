"use strict";
/* Telecomando sul telefono. Dal Mac passa dal server locale; online collega i due browser con PeerJS. */
const statoGioco = () => {
  const inGioco = !!P() && $("gioco").classList.contains("attiva");
  const n = inGioco ? P().usciti.at(-1) : null;
  return {inGioco, numero:n || null, smorfia:n ? FRASI[n-1][1] : "", estratti:inGioco ? P().usciti.length : 0,
    auto, occupato, manuale:S.opz.manuale, zitta:silenziosa()};
};

function esegui(c) {
  if (!P() || !$("gioco").classList.contains("attiva")) return;
  if (c === "avanti") {
    if (occupato || aperta("verifica")) return;
    if (aperta("vittoria")) return $("bOk").click();
    chiudi("pausa"); estrai();
  } else if (c === "ripeti") $("bRipeti").click();
  else if (c === "pausa") { if (auto) pausa("In pausa", "", "⏸️", "pausa"); }
  else if (c === "continua") {
    if (aperta("vittoria")) $("bOk").click();
    else if (!aperta("verifica")) { continua(); if (!S.opz.manuale && !occupato) estrai(); }
  } else if (c === "modo") {
    S.opz.manuale = !S.opz.manuale; $("manuale").checked = S.opz.manuale; salva();
    if (S.opz.manuale) fermaTimer(); else if (auto && !occupato) programma();
  } else if (c === "vinto") { if (!silenziosa()) apriVerifica(); }
  else if (c === "finisci") { if (!aperta("vittoria")) { pausa(); chiudi("pausa"); chiudi("verifica"); fineGioco(); } }
}

$("qrChiudi").onclick = () => chiudi("qrFin");
function mostraQr(src, url, testo) {
  $("qr").src = src; $("qrUrl").textContent = url; $("qrTesto").textContent = testo; apri("qrFin");
}

if (SUL_MAC) {
  const pausaBreve = ms => new Promise(r => setTimeout(r, ms));
  setInterval(() => fetch("/api/stato", {method:"POST", headers:INTESTA, body:JSON.stringify(statoGioco())}).catch(() => {}), 600);
  (async () => {
    for (;;) {
      try {
        const r = await fetch("/api/comandi", {headers:INTESTA});
        if (!r.ok) throw 0;
        (await r.json()).forEach(esegui);
      } catch { await pausaBreve(3000); }
    }
  })();
  $("bTelefono").onclick = $("bTelefono2").onclick = async () => {
    let url = null;
    try { url = (await (await fetch("/api/telecomando", {headers:INTESTA})).json()).url; } catch {}
    if (!url) return alert("Per il telecomando aprite la tombola con «Avvia Tombola» e collegate il Mac al Wi-Fi.");
    mostraQr("/api/qr?" + Date.now(), url, "Telefono sullo stesso Wi-Fi del Mac: inquadrate il codice con la fotocamera.");
  };
} else {
  // codice segreto della "stanza": chi non ha il QR non può comandare la partita
  let stanza = localStorage.getItem("tombola-stanza");
  const nuovaStanza = !stanza;
  if (nuovaStanza) stanza = "tombola-" + Array.from(crypto.getRandomValues(new Uint8Array(12)), b => (b % 36).toString(36)).join("");
  let peer = null, telefoni = [], pronto = null;

  const collega = () => pronto ||= (async () => {
    await Promise.all([caricaScript(LIB_PEER), caricaScript(LIB_QR)]);
    localStorage.setItem("tombola-stanza", stanza);
    peer = new Peer(stanza);
    peer.on("connection", conn => {
      conn.on("open", () => { telefoni.push(conn); chiudi("qrFin"); });
      conn.on("data", d => { if (typeof d?.c === "string") esegui(d.c); });
      conn.on("close", () => telefoni = telefoni.filter(t => t !== conn));
    });
    peer.on("disconnected", () => setTimeout(() => { if (!peer.destroyed) peer.reconnect(); }, 2000));
    // dopo un ricaricamento il codice può risultare ancora occupato per qualche secondo: riprova
    peer.on("error", e => { if (e.type === "unavailable-id" || peer.destroyed) { pronto = null; setTimeout(collega, 4000); } });
  })().catch(e => { pronto = null; throw e; });

  setInterval(() => { const s = statoGioco(); telefoni.forEach(t => t.open && t.send(s)); }, 600);

  $("bTelefono").onclick = $("bTelefono2").onclick = async () => {
    try { await collega(); } catch { return alert("Non riesco a preparare il telecomando: controllate la connessione a Internet."); }
    const url = new URL("telecomando.html#r=" + stanza, location.href).href;
    const q = qrcode(0, "M"); q.addData(url); q.make();
    mostraQr(q.createDataURL(10, 30), url, "Inquadrate il codice con la fotocamera del telefono (serve Internet).");
  };
  if (!nuovaStanza) collega().catch(() => {});
}
