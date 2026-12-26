# 🎄 La Tombola di Natale

Tombola digitale da proiettare in TV, con banditore vocale, smorfia, telecomando sul telefono e montepremi (1 € a cartella).

## Versione web

https://pietrosanto2007-rgb.github.io/tombola-di-natale/

Funziona in qualsiasi browser; le cartelle si inseriscono a mano e restano salvate in quel browser. Il telecomando funziona anche online (serve Internet); la lettura da foto richiede la versione sul Mac.

## Come si avvia (macOS)

Doppio clic su **Avvia Tombola.command**: si apre in Chrome su `http://localhost:8777`.
Serve Python 3; per leggere le cartelle dalle foto servono anche i Command Line Tools di Apple (`swiftc`).

## Cosa fa

- Estrazione automatica o a richiesta, con voce e una frase per ogni numero
- Cartelle da foto, a mano o stampate dall'app, ricordate per numero da un anno all'altro
- Vincite riconosciute da sole, annunciate subito oppure solo nel riepilogo finale
- Telecomando dal telefono sullo stesso Wi-Fi (QR con codice di accesso)
- Pausa automatica, comandi vocali, neve, lucine e fuochi d'artificio

## Tasti

Spazio: pausa/continua · → prossimo numero · R ripeti · V ho vinto · F schermo intero

L'archivio delle cartelle sta in `~/Library/Application Support/Tombola di Natale` e non fa parte del repository.
