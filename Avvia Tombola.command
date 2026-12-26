#!/bin/sh
# Doppio clic: apre la tombola nel browser. Lasciate aperta questa finestra mentre giocate.
cd "$(dirname "$0")"
[ -x ocr ] && [ ocr -nt ocr.swift ] || { echo "Preparo la lettura delle foto..."; swiftc -O ocr.swift -o ocr || echo "Lettura foto non disponibile: inserite i numeri a mano."; }
(sleep 1; open -a "Google Chrome" http://localhost:8777 2>/dev/null || open http://localhost:8777) &
exec python3 server.py 8777
