"use strict";
/* Telecomando online: TV e telefono si parlano attraverso due server di messaggi pubblici (MQTT),
   così funziona anche quando il Wi-Fi non lascia vedere i dispositivi tra loro.
   Tutto è cifrato con il segreto contenuto nel QR. */
const SERVER_MESSAGGI = ["wss://broker.emqx.io:8084/mqtt", "wss://broker.hivemq.com:8884/mqtt"];

async function creaCanale(segreto, ruolo, alMessaggio) {
  const te = new TextEncoder(), td = new TextDecoder();
  const impronta = async t => new Uint8Array(await crypto.subtle.digest("SHA-256", te.encode(t)));
  const chiave = await crypto.subtle.importKey("raw", await impronta("chiave " + segreto), "AES-GCM", false, ["encrypt", "decrypt"]);
  const radice = "tombola/" + Array.from((await impronta("canale " + segreto)).slice(0, 12), b => b.toString(16).padStart(2, "0")).join("");
  const ascolto = radice + (ruolo === "tv" ? "/comandi" : "/stato");
  const invio = radice + (ruolo === "tv" ? "/stato" : "/comandi");

  const testo = s => { const b = te.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
  const pacchetto = (tipo, corpo) => {
    const lung = []; let n = corpo.length;
    do { lung.push(n % 128 | (n > 127 ? 128 : 0)); n = n >> 7; } while (n);
    return new Uint8Array([tipo, ...lung, ...corpo]);
  };

  const visti = new Set();
  const ricevi = async dati => {
    try {
      const chiaro = await crypto.subtle.decrypt({name:"AES-GCM", iv:dati.slice(0, 12)}, chiave, dati.slice(12));
      const m = JSON.parse(td.decode(chiaro));
      if (visti.has(m.id)) return;   // arriva da tutti e due i server: vale una volta sola
      visti.add(m.id);
      if (visti.size > 500) visti.delete(visti.values().next().value);
      alMessaggio(m);
    } catch {}
  };

  const linee = SERVER_MESSAGGI.map(url => {
    const linea = {ws:null, pronta:false};
    const apri = () => {
      const ws = linea.ws = new WebSocket(url, "mqtt");
      ws.binaryType = "arraybuffer";
      let resto = new Uint8Array(0);
      const scadenza = setTimeout(() => { if (!linea.pronta) ws.close(); }, 8000);
      ws.onopen = () => ws.send(pacchetto(0x10, [...testo("MQTT"), 4, 2, 0, 60, ...testo("tmb" + Math.random().toString(36).slice(2, 12))]));
      ws.onmessage = e => {
        resto = new Uint8Array([...resto, ...new Uint8Array(e.data)]);
        for (;;) {
          let i = 1, n = 0, m = 1, b = 128;
          while (b & 128) { if (i >= resto.length) return; b = resto[i++]; n += (b & 127) * m; m *= 128; }
          if (resto.length < i + n) return;
          const tipo = resto[0] >> 4, corpo = resto.slice(i, i + n);
          resto = resto.slice(i + n);
          if (tipo === 2) ws.send(pacchetto(0x82, [0, 1, ...testo(ascolto), 0]));
          else if (tipo === 9) linea.pronta = true;
          else if (tipo === 3) ricevi(corpo.slice(2 + (corpo[0] << 8 | corpo[1])));
        }
      };
      ws.onclose = () => { clearTimeout(scadenza); linea.pronta = false; setTimeout(apri, 1500); };
    };
    apri();
    setInterval(() => { if (linea.pronta) linea.ws.send(new Uint8Array([0xc0, 0])); }, 25000);
    return linea;
  });

  return {
    async manda(oggetto) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const chiuso = await crypto.subtle.encrypt({name:"AES-GCM", iv}, chiave,
        te.encode(JSON.stringify({...oggetto, id:Math.random().toString(36).slice(2)})));
      const p = pacchetto(0x30, [...testo(invio), ...iv, ...new Uint8Array(chiuso)]);
      let inviati = 0;
      linee.forEach(l => { if (l.pronta) { l.ws.send(p); inviati++; } });
      if (!inviati) throw new Error("non collegato");
    }
  };
}
