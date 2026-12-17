# Lokalno prepoznavanje teksta

Datoteka `tesseract.js` sadrži jezgru WebAssembly i dva jezična modela. [Čitač](../ocr.js) ih raspakirava u pregledniku i pokreće zasebnu radnu nit. Ulazne slike ne šalje na poslužitelj. Za pokretanje su potrebni Web Workers, WebAssembly SIMD i `DecompressionStream`.

## Podrijetlo

| Sadržaj | Izvorni paket | Datoteka u paketu | SHA-256 izvorne datoteke |
|---|---|---|---|
| Jezgra | [tesseract.js-core 6.0.0](https://registry.npmjs.org/tesseract.js-core/-/tesseract.js-core-6.0.0.tgz) | `tesseract-core-simd-lstm.wasm.js` | `9d7c43fb206dc9f48475228b46bf35f888fa9e6259da2e67d5a75c77049f2dc7` |
| Hrvatski | [@tesseract.js-data/hrv 1.0.0](https://registry.npmjs.org/@tesseract.js-data/hrv/-/hrv-1.0.0.tgz) | `4.0.0_best_int/hrv.traineddata.gz` | `3256cd52165cb82f5f136264daf68ee54320ee68fad6a4a9ddfd1bc1861f806a` |
| Engleski | [@tesseract.js-data/eng 1.0.0](https://registry.npmjs.org/@tesseract.js-data/eng/-/eng-1.0.0.tgz) | `4.0.0_best_int/eng.traineddata.gz` | `45b4cb346724ac1774f1c36f42f182b887bcdb28ebe63e6fff90ac41f3fcff91` |

[Jezgra](https://github.com/naptha/tesseract.js-core/tree/v6.0.0) i [izvorni modeli Tesseracta](https://github.com/tesseract-ocr/tessdata_best) objavljeni su uz [licenciju Apache 2.0](LICENCA-Apache-2.0.txt). Distribucijski paketi jezičnih podataka u svojim metapodacima navode [licenciju MIT](LICENCA-MIT.txt). Preuzete su samo datoteke iz tablice.

Radi otvaranja putem `file://` sadržaj je spremljen u lokalnoj skripti kao objekt `window.ZVANJE.ocrAssets`. Polje `core` sadrži izvornu jezgru komprimiranu gzipom i kodiranu u Base64. Polja `hrv` i `eng` sadrže izvorne datoteke gzip kodirane u Base64. Za provjeru izvora dekodirajte sva tri polja iz Base64, raspakirajte samo `core` i usporedite sažetke SHA-256 iz tablice.
