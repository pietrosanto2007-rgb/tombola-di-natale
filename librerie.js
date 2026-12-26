"use strict";
/* Librerie per il telecomando online: versioni fisse, controllate con l'impronta */
const LIB_PEER = ["https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js", "sha384-nlUQ8ZqCbvStErob+biJNzSgltf6urV3VGqhfIfzhmg9RXmpeRm76ELw0pYnKlTR"];
const LIB_QR = ["https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js", "sha384-8FWZA6BGMXhsfO+BLtrJK0We6gg5o1JyO8xQm6peWDEUs17ACA5ziE/NIAkl9z2k"];
function caricaScript([src, impronta]) {
  return new Promise((ok, no) => {
    const s = document.createElement("script");
    s.src = src; s.integrity = impronta; s.crossOrigin = "anonymous";
    s.onload = ok; s.onerror = () => { s.remove(); no(new Error(src)); };
    document.head.append(s);
  });
}
