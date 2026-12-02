/*
  PROPIS · drugi, neovisni prijepis brojeva iz propisa za polje ekonomija
  ----------------------------------------------------------------------------
  Ova datoteka nije prepisana iz pravila/drustvene_ekonomija.js, nego iz teksta propisa.
  Provjera 01_pravila.js uspoređuje dva prijepisa, pa pogreška u jednom ispliva kao razlika.

  Izvori
    Kriteriji  Nacionalni sveučilišni, znanstveni i umjetnički kriteriji, NN 42/26 (na snazi od 29. 4. 2026.)
    Zakon      Zakon o visokom obrazovanju i znanstvenoj djelatnosti, NN 119/22 i 110/26 (izmjene na snazi od 30. 9. 2026.)
  Prijepis: 2. 12. 2026.
*/
module.exports = {
  redovni: {
    /* čl. 31. st. 1., tablica 14 */
    bodovi: { a1_Q1: 2.5, a1_Q2: 2, a1_Q3: 1, a1_Q4: 1, a1_poglavlje: 1, a1_knjiga: 3, a2: 0.75, a2_knjiga: 2.25, a3: 0.5, a3_knjiga: 1.5 },
    /* čl. 30. st. 15.: do četiri autora puni bodovi, pet ili šest polovina, više od šest B/N */
    udio: [[1, 1], [4, 1], [5, 0.5], [6, 0.5], [7, 1 / 7], [8, 1 / 8], [10, 1 / 10]],
    /* čl. 31. st. 2., tablica 15: kumulativno, (nakon prethodnog izbora), radovi glavnog ili samostalnog autora */
    izbor: {
      1: { kumulativno: [3, 2, 1], nakon: null, glavni_autor: 1 },
      2: { kumulativno: [7, 4, 3], nakon: [2, 1, 1], glavni_autor: 2 },
      3: { kumulativno: [12, 9, 4], nakon: [3, 2.5, 0.5], glavni_autor: 4 },
      4: { kumulativno: [17, 14, 5], nakon: [3, 2.5, 0.5], glavni_autor: 6 }
    },
    /* čl. 31. st. 3., tablica 16 */
    reizbor: {
      1: { kumulativno: [5, 3, 2], nakon: [1, 0.5, 0.5] },
      2: { kumulativno: [9.5, 6.5, 3.5], nakon: [1.5, 1.25, 0.25] },
      3: { kumulativno: [14.5, 11.5, 4.5], nakon: [1.5, 1.25, 0.25] }
    },
    /* čl. 30. st. 9., 12., 13. i 17. */
    isti_casopis_udio: 0.5, isti_casopis_izuzeti: ["Q1", "Q2"], urednik_udio: 1 / 3, zbornici_udio: 1 / 3, prihvaceni_najvise: 1,
    /* čl. 41. st. 2., tablica 22: ukupno, najmanje A, B i C. Za trajni izbor tablica propisuje i najmanje jedan kriterij C. */
    doprinosi: { 1: [3, 1, 1, 0], 2: [5, 1, 1, 0], 3: [7, 2, 2, 0], 4: [9, 3, 3, 1] },
    doprinosi_reizbor: 1,                       // čl. 41. st. 3.
    mentorstva: { 1: 2, 2: 3, 3: 3, 4: 3 },    // čl. 43. t. 1.
    /* čl. 6.: tri od sedam za redovitog profesora, četiri od sedam za trajni izbor */
    horizontalni: { 3: [3, 7], 4: [4, 7] },
    /* čl. 8., tablica 1, polje 5.01 Ekonomija: najmanji broj citata bez autocitata */
    citati: { 3: 10, 4: 20 },
    /* čl. 4. st. 4. do 6. i st. 8.: nastava u godišnjim normama */
    nastava: { 2: 2.5, 3: 5, 4: 7.5 }, nastava_reizbor: 2.5
  },
  prijelazni: {
    /* Prilog I., čl. 17. st. 17. */
    bodovi: { a1_Q1: 2, a1_Q2: 2, a1_Q3: 1, a1_Q4: 1, a1_poglavlje: 1, a1_knjiga: 3, a2: 0.75, a2_knjiga: 2.25, a3: 0.5, a3_knjiga: 1.5 },
    /* Prilog I., čl. 17. st. 12.: do tri autora cijeli rad, četiri ili pet polovina, više od pet B/N */
    udio: [[1, 1], [3, 1], [4, 0.5], [5, 0.5], [6, 1 / 6], [8, 1 / 8]],
    /* Prilog I., čl. 17. st. 18.: bodovi nakon izbora na prethodno radno mjesto */
    nakon: { 1: [3, 2, 1], 2: [4, 2, 2], 3: [5, 5, 1], 4: [5, 5, 1] },
    /* Prilog I., čl. 18. st. 2. i 3., čl. 17. st. 14. i 16. */
    wos_scopus: 2, samostalni: { 1: 1, 2: 2, 3: 2, 4: 2 }, hrvatski: 1, prihvaceni_najvise: 1,
    /* Prilog I., čl. 17. st. 10. i 11. */
    isti_casopis_udio: 0.5, urednik_udio: 1 / 3,
    /* Prilog I., čl. 38. */
    reizbor_udio: 0.5,
    /* Prilog II., čl. 1., tablica 1: najmanje A, B i C (ukupno je njihov zbroj) */
    doprinosi: { 1: [2, 1, 1, 0], 2: [4, 2, 2, 0], 3: [7, 3, 3, 1], 4: [10, 4, 4, 2] },
    doprinosi_reizbor: 1,                       // Prilog II., čl. 3.
    mentorstva: { 1: 2, 2: 5, 3: 5, 4: 5 }      // Prilog II., čl. 2., A. t. 1.
  },
  /* Broj posebnih kriterija u popisu: čl. 43., 44. i 45. te Prilog II., čl. 2., skupine A, B i C */
  popis_kriterija: { redovni: [15, 13, 13], prijelazni: [10, 11, 10] },
  /* Zakon, čl. 41. do 43. */
  rokovi: { trajanje_izbora_godina: 5, najranije_pokretanje_godina_prije: 1, rok_za_dokaze_dana: 15, misljenje_povjerenstva_dana: 30, odluka_vijeca_dana: 30, dostava_maticnom_odboru_dana: 8, odluka_maticnog_odbora_dana: 90, reizbor_dovrsiti_mjeseci: 6 },
  /* Kriteriji, čl. 100. i čl. 98. st. 1.: na snazi od 29. 4. 2026., prijelazno razdoblje 60 mjeseci */
  vrijedi_od: "2026-04-29", prijelazno_do: "2031-04-29"
};
