"use strict";
/* Collegamento con il telecomando sul telefono (passa dal server sul Mac) */
if (location.protocol.startsWith("http")) {
  const pausaBreve = ms => new Promise(r => setTimeout(r, ms));

  const inviaStato = () => {
    const inGioco = !!P() && $("gioco").classList.contains("attiva");
    const n = inGioco ? P().usciti.at(-1) : null;
    fetch("/api/stato", {method:"POST", headers:INTESTA, body:JSON.stringify({
      inGioco, numero:n || null, smorfia:n ? FRASI[n-1][1] : "", estratti:inGioco ? P().usciti.length : 0,
      auto, occupato, manuale:S.opz.manuale, zitta:silenziosa()})}).catch(() => {});
  };
  setInterval(inviaStato, 600);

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
    $("qr").src = "/api/qr?" + Date.now(); $("qrUrl").textContent = url; apri("qrFin");
  };
  $("qrChiudi").onclick = () => chiudi("qrFin");
}
