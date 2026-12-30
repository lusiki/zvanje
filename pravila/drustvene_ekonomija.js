/*
  PRAVILA · društvene znanosti, polje ekonomija (5.01)
  ----------------------------------------------------------------------------
  Ova datoteka sadrži samo podatke. Svaki broj ima izvor u propisu.
  Motor (sustav/motor.js) čita ove tablice i ništa ne pretpostavlja sam.

  Izvori
    Zakon      Zakon o visokom obrazovanju i znanstvenoj djelatnosti, NN 119/22 i 110/26
    Kriteriji  Nacionalni sveučilišni, znanstveni i umjetnički kriteriji, NN 42/26
               (na snazi od 29. 4. 2026., prijelazno razdoblje 60 mjeseci)

  Provjera 18. 11. 2026. prema tekstu NN 42/26: dodani su uvjeti iz čl. 30. st. 2. i 17. (recenzija,
  jedan prihvaćeni rad), horizontalni kriteriji iz čl. 6., nastupno predavanje iz čl. 4. st. 2.
  te doktorat i Upisnik iz čl. 39. st. 3. Zakona.

  Provjera 2. 12. 2026. dvostrukim unosom (testovi/propis.js i testovi/01_pravila.js): u tablici 22 za trajni izbor
  upisan je najmanje jedan kriterij skupine C, uz H4 je upisan najmanji broj citata iz čl. 8., ograničenje istog
  časopisa svedeno je na radove u časopisima (čl. 30. st. 12.), popisani su postupci koje aplikacija ne računa,
  a uz ograničenja su ispisana radna tumačenja.

  Provjereno na predmetu: izbor iz docenta u izvanrednog profesora (razina 2)
  i reizbor docenta (razina 1). Ostale razine prepisane su iz istih tablica.
*/
(function (root) {
  var pravila = {
    oznaka: "drustvene_ekonomija",
    naziv: "Društvene znanosti, polje ekonomija (5.01)",
    stanje_propisa: "2026-12-02",
    /* Inačica ove datoteke. Mijenja se kad se promijeni bilo koja tablica, da se uz rezultat zna kojim je pravilima izračunat. */
    inacica: "2026-12-02",
    vrijedi_od: "2026-04-29",
    prijelazno_do: "2031-04-29",

    /* Polja koja ova datoteka pokriva. Po ovome registar (sustav/registar.js) nalazi pravila za polje iz predmeta. */
    polja: ["5.01"],
    /* Tko je i kako provjerio ovu datoteku. Ispisuje se na zaslonu Putovi i na stranicama s kriterijima.
       strucnjak_polja ostaje prazan dok pravila ne potvrdi osoba iz polja, imenom i datumom. */
    provjera: {
      tko: "autor aplikacije",
      datum: "2026-12-02",
      opis: "Dvostruki unos svih tablica i usporedba s neovisnim bodovanjem. Na stvarnom predmetu provjereni su izbor iz docenta u izvanrednog profesora i reizbor docenta.",
      strucnjak_polja: null
    },

    izvori: {
      zakon: "Zakon o visokom obrazovanju i znanstvenoj djelatnosti, NN 119/22 i 110/26",
      kriteriji: "Nacionalni sveučilišni, znanstveni i umjetnički kriteriji, NN 42/26"
    },

    razine: {
      /* Pristupnik koji se prvi put bira na znanstveno-nastavno radno mjesto. */
      nema: { razina: 0, naziv: "bez prethodnog izbora", naziv_genitiv: "bez prethodnog izbora" },
      docent: { razina: 1, naziv: "docent", naziv_genitiv: "docenta" },
      izvanredni: { razina: 2, naziv: "izvanredni profesor", naziv_genitiv: "izvanrednog profesora" },
      redoviti: { razina: 3, naziv: "redoviti profesor", naziv_genitiv: "redovitog profesora" },
      trajni: { razina: 4, naziv: "redoviti profesor u trajnom izboru", naziv_genitiv: "redovitog profesora u trajnom izboru" }
    },

    /* Rokovi postupka. Zakon, čl. 41. do 43., s izmjenama iz NN 110/26. */
    rokovi: {
      trajanje_izbora_godina: 5,              // čl. 41. st. 1.
      najranije_pokretanje_godina_prije: 1,   // čl. 43. st. 2. (NN 110/26, čl. 21.)
      rok_za_dokaze_dana: 15,                 // čl. 43. st. 5.
      misljenje_povjerenstva_dana: 30,        // čl. 43. st. 6.
      odluka_vijeca_dana: 30,                 // čl. 43. st. 7.
      dostava_maticnom_odboru_dana: 8,        // čl. 43. st. 8.
      odluka_maticnog_odbora_dana: 90,        // čl. 43. st. 9. (NN 110/26)
      reizbor_dovrsiti_mjeseci: 6             // čl. 42. st. 1.
    },

    rezimi: {

      /* ------------------------------------------------------------------ */
      redovni: {
        oznaka: "redovni",
        naziv: "Redovni kriteriji",
        izvor: "Kriteriji, čl. 30. i 31.",

        /* Tablica 14. Bodovanje radova u području Društvene znanosti. */
        bodovi: {
          a1_Q1: 2.5, a1_Q2: 2.0, a1_Q3: 1.0, a1_Q4: 1.0,
          a1_poglavlje: 1.0, a1_knjiga: 3.0,
          a2: 0.75, a2_knjiga: 2.25,
          a3: 0.5, a3_knjiga: 1.5
        },
        bodovi_izvor: "čl. 31. st. 1., tablica 14",

        /* čl. 30. st. 15. Do četiri autora puni bodovi, pet ili šest polovina, više od šest B/N. */
        udio_autora: [
          { do_autora: 4, faktor: 1 },
          { do_autora: 6, faktor: 0.5 },
          { do_autora: 9999, podijeli_s_brojem_autora: true }
        ],
        udio_autora_izvor: "čl. 30. st. 15.",

        /* Tablica 15. Kumulativni minimum, minimum nakon prethodnog izbora i broj
           radova u kojima je pristupnik glavni ili samostalni autor (kumulativno). */
        izbor: {
          1: { kumulativno: { a1: 3, a2: 2, a3: 1 }, nakon: null, glavni_autor: 1 },
          2: { kumulativno: { a1: 7, a2: 4, a3: 3 }, nakon: { a1: 2, a2: 1, a3: 1 }, glavni_autor: 2 },
          3: { kumulativno: { a1: 12, a2: 9, a3: 4 }, nakon: { a1: 3, a2: 2.5, a3: 0.5 }, glavni_autor: 4 },
          4: { kumulativno: { a1: 17, a2: 14, a3: 5 }, nakon: { a1: 3, a2: 2.5, a3: 0.5 }, glavni_autor: 6 }
        },
        izbor_izvor: "čl. 31. st. 2., tablica 15",

        /* Tablica 16. Reizbor na postojeće radno mjesto. */
        reizbor: {
          1: { kumulativno: { a1: 5, a2: 3, a3: 2 }, nakon: { a1: 1, a2: 0.5, a3: 0.5 } },
          2: { kumulativno: { a1: 9.5, a2: 6.5, a3: 3.5 }, nakon: { a1: 1.5, a2: 1.25, a3: 0.25 } },
          3: { kumulativno: { a1: 14.5, a2: 11.5, a3: 4.5 }, nakon: { a1: 1.5, a2: 1.25, a3: 0.25 } }
        },
        reizbor_izvor: "čl. 31. st. 3., tablica 16",

        /* Višak iz više skupine može pokriti nižu, obrnuto ne. čl. 30. st. 11. */
        prijenos_viska_izvor: "čl. 30. st. 11.",

        /* Što se uopće smije bodovati. čl. 30. st. 2., 8., 10., 17. i 18. */
        rad: {
          recenzija_obvezna: true, recenzija_izvor: "čl. 30. st. 2.",
          prihvaceni_najvise: 1, prihvaceni_izvor: "čl. 30. st. 17.",          // rad priznat na temelju potvrde uredništva
          jedan_po_svesku_izvor: "čl. 30. st. 8. i 10.",                        // jedan rad po zborniku, jedno poglavlje po knjizi
          objava_obvezna: ["knjiga"], objava_obvezna_izvor: "čl. 30. st. 10.",  // "Knjiga mora biti objavljena da bi se mogla vrednovati."
          ranije_bodovan_izvor: "čl. 30. st. 18."
        },

        /* Horizontalni kriteriji. čl. 6. Tri od sedam za redovitog profesora, četiri od sedam za trajni izbor.
           Ne vrednuju se u reizboru (čl. 4. st. 7.) ni uz prijelazne kriterije (čl. 98. st. 1.). */
        horizontalni: {
          3: { potrebno: 3, od: 7, izvor: "čl. 6. st. 1." },
          4: { potrebno: 4, od: 7, izvor: "čl. 6. st. 2." },
          /* trazi: što se traži za razinu 3 (redoviti profesor) i razinu 4 (trajni izbor). */
          popis: [
            { oznaka: "H1", naziv: "Članstvo u projektnom timu", trazi: {
              3: "Članstvo u projektnom timu najmanje jednog projekta. Projekt može biti kompetitivni znanstveno-istraživački, kompetitivni razvojno-stručni, izravno ugovoreni, institucijski ili ostali.",
              4: "Članstvo u projektnom timu najmanje dvaju projekata. Projekti mogu biti kompetitivni znanstveno-istraživački, kompetitivni razvojno-stručni, institucijski ili ostali." } },
            { oznaka: "H2", naziv: "Vođenje projekta ili radnog paketa", trazi: {
              3: "Vođenje najmanje jednog projekta ili institucijsko vođenje radnog paketa u najmanje jednom projektu. Projekt može biti kompetitivni, izravno ugovoreni ili institucijski. Isti projekt može se računati i za H1.",
              4: "Vođenje najmanje jednog kompetitivnog projekta ili institucijsko vođenje radnog paketa u njemu, ili vođenje dvaju izravno ugovorenih projekata. Isti projekt može se računati i za H1." } },
            { oznaka: "H3", naziv: "Mentorstvo obranjenog doktorskog rada", trazi: {
              3: "Mentorstvo ili komentorstvo najmanje jednog obranjenog doktorskog rada, ili institucijsko mentorstvo uz najmanje jedan zajednički rad s doktorandom iz teme doktorata.",
              4: "Mentorstvo ili komentorstvo najmanje jednog obranjenog doktorskog rada, ili institucijsko mentorstvo uz najmanje jedan zajednički rad s doktorandom iz teme doktorata." } },
            /* čl. 8., tablica 1, polje 5.01 Ekonomija: 10 citata za redovitog profesora, 20 za trajni izbor. */
            { oznaka: "H4", naziv: "Broj citata bez autocitata", najmanje: { 3: 10, 4: 20 }, najmanje_izvor: "čl. 8., tablica 1", trazi: {
              3: "Najmanje 10 citata bez autocitata pristupnika, prema čl. 8., tablica 1, polje ekonomija.",
              4: "Najmanje 20 citata bez autocitata pristupnika, prema čl. 8., tablica 1, polje ekonomija." } },
            { oznaka: "H5", naziv: "Sveučilišni udžbenik ili znanstvena knjiga", trazi: {
              3: "Objavljen sveučilišni udžbenik ili znanstvena knjiga iz područja odnosno polja izbora, uz najmanje jedan bod prema broju koautora. Knjiga iskorištena ovdje ne može se koristiti za vertikalne kriterije.",
              4: "Objavljen sveučilišni udžbenik ili znanstvena knjiga iz područja odnosno polja izbora, uz najmanje jedan bod prema broju koautora. Knjiga iskorištena ovdje ne može se koristiti za vertikalne kriterije." } },
            { oznaka: "H6", naziv: "Glavni ili izvršni urednik časopisa", trazi: {
              3: "Glavni ili izvršni urednik časopisa indeksiranog u bazama WoS ili Scopus, najmanje jedan mandat.",
              4: "Glavni ili izvršni urednik časopisa indeksiranog u bazama WoS ili Scopus, najmanje jedan mandat." } },
            { oznaka: "H7", naziv: "Mentorstvo diplomskih radova", trazi: {
              3: "Mentorstvo pri izradi sedam diplomskih radova.",
              4: "Mentorstvo pri izradi deset diplomskih radova." } }
          ]
        },

        ogranicenja: {
          /* Najviše polovina kumulativnog minimuma skupine iz istog časopisa, osim Q1 i Q2.
             Stavak govori o radovima u istom znanstvenom časopisu. Knjiga, poglavlje i rad u zborniku nisu radovi u časopisu,
             pa ih ograničenje ne obuhvaća (vrste, zbornici). Za poglavlja i zbornike vrijede st. 8. do 10. */
          isti_casopis: { udio: 0.5, osnovica: "kumulativno_skupina", izuzete_kategorije: ["a1_Q1", "a1_Q2"], vrste: ["clanak"], zbornici: false, izvor: "čl. 30. st. 12.",
            opseg: "Vrijedi za članke u istom znanstvenom časopisu. Knjige, poglavlja i radovi u zbornicima nisu pod ovim ograničenjem." },
          /* Najviše trećina potrebnog minimuma iz časopisa ili publikacija u kojima je pristupnik bio urednik ili član uredništva. */
          urednik: { udio: 1 / 3, osnovica: "kumulativno_ukupno", izvor: "čl. 30. st. 13.",
            tumacenje: "Propis govori o trećini potrebnog minimalnog broja bodova i ne kaže kojeg. Primijenjen je ukupni kumulativni minimum. To je radno tumačenje koje potvrđuje povjerenstvo." },
          /* Najviše trećina minimuma nakon prethodnog izbora iz zbornika radova. */
          zbornici: { udio: 1 / 3, osnovica: "nakon_ukupno", izvor: "čl. 30. st. 9.",
            tumacenje: "Propis trećinu veže uz minimum nakon prethodnog izbora. Pri prvom izboru taj minimum nije propisan, pa se trećina računa od kumulativnog minimuma. Isti priznati bodovi iz zbornika ulaze i u karijerni zbroj. To je radno tumačenje koje potvrđuje povjerenstvo." }
        },

        /* Posebni kriteriji. Tablica 22: ukupno A+B+C, najmanje A i najmanje B, a za trajni izbor i najmanje jedan C. */
        doprinosi: {
          izbor: {
            1: { ukupno: 3, A: 1, B: 1, C: 0 },
            2: { ukupno: 5, A: 1, B: 1, C: 0 },
            3: { ukupno: 7, A: 2, B: 2, C: 0 },
            4: { ukupno: 9, A: 3, B: 3, C: 1 }
          },
          /* Tablica propisuje najmanji broj kriterija. Isti kriterij ostvaren u dvama razdobljima broji se jednom. */
          tumacenje: "Broje se različiti kriteriji. Kriterij ostvaren i prije i nakon prethodnog izbora broji se jednom. To je radno tumačenje koje potvrđuje povjerenstvo.",
          /* Popis posebnih kriterija za odabir u aplikaciji. Nazivi i uvjeti su sažeti vlastitim riječima, prijepis 2. 12. 2026.
             Mjerodavan je tekst propisa: čl. 43. (A), čl. 44. (B) i čl. 45. (C). Jedan rad ili postignuće vrijedi samo za jedan kriterij. */
          popis_napomena: "Nazivi i uvjeti u popisu su sažeti. Mjerodavan je tekst propisa, a ispunjenje utvrđuje povjerenstvo. Isti rad ili postignuće vrijedi samo za jedan kriterij.",
          popis: {
            A: [
              { oznaka: "A1", naziv: "Mentorstvo završnih i diplomskih radova", trazi: "Docent najmanje 2 obranjena rada nakon doktorata. Viša mjesta najmanje 3 nakon prethodnog izbora.", izvor: "čl. 43. t. 1." },
              { oznaka: "A2", naziv: "Mentorstvo doktorskih radova", trazi: "Najmanje 1 bod. Mentor 1 bod, komentor 1 bod uz najviše dva komentora, inače 1/N.", izvor: "čl. 43. t. 2." },
              { oznaka: "A3", naziv: "Rad u koautorstvu sa studentom", trazi: "Najmanje 1 objavljen ili prihvaćen rad sa studentom iz teme njegova rada. Viša mjesta nakon prethodnog izbora.", izvor: "čl. 43. t. 3." },
              { oznaka: "A4", naziv: "Rad u koautorstvu s doktorandom", trazi: "Najmanje 1 rad s doktorandom kojem ste mentor ili komentor, ili 2 rada s doktorandom s kolegija.", izvor: "čl. 43. t. 4." },
              { oznaka: "A5", naziv: "Usavršavanje u struci ili nastavi", trazi: "Docent najmanje 3 mjeseca nakon diplome. U inozemstvu: izvanredni 6, redoviti 9, trajni izbor 12 mjeseci.", izvor: "čl. 43. t. 5." },
              { oznaka: "A6", naziv: "Sveučilišni udžbenik ili priručnik", trazi: "Najmanje 1 bod. Do 5 koautora 1 bod, 6 ili 7 koautora 0,5, više od toga 1/N.", izvor: "čl. 43. t. 6." },
              { oznaka: "A7", naziv: "Inoviranje nastavnog sadržaja", trazi: "Novi studijski program, novi kolegij, recenzirani e-materijali ili novi postav, uz odobrenje nadležnog tijela.", izvor: "čl. 43. t. 7." },
              { oznaka: "A8", naziv: "Otvoreni nastavni resursi", trazi: "Najmanje 1 recenziran i prihvaćen e-kolegij s otvorenim sadržajem i interakcijom sa studentima.", izvor: "čl. 43. t. 8." },
              { oznaka: "A9", naziv: "Recenziranje studijskog programa", trazi: "Recenzent ili izvjestitelj najmanje 1 programa u akreditaciji, ili član akreditacijskog povjerenstva.", izvor: "čl. 43. t. 9." },
              { oznaka: "A10", naziv: "Recenziranje udžbenika ili knjige", trazi: "Recenzent najmanje 1 udžbenika, priručnika ili znanstvene knjige koja se koristi u nastavi.", izvor: "čl. 43. t. 10." },
              { oznaka: "A11", naziv: "Koordiniranje suradnje s nastavnim bazama", trazi: "Institucionalna koordinacija suradnje s nastavnim bazama najmanje jednu akademsku godinu.", izvor: "čl. 43. t. 11." },
              { oznaka: "A12", naziv: "Nastava u inozemstvu na stranom jeziku", trazi: "Gostujući nastavnik na inozemnom učilištu, najmanje 25 kontaktnih sati na stranom jeziku.", izvor: "čl. 43. t. 12." },
              { oznaka: "A13", naziv: "Nastava na stranom jeziku u Hrvatskoj", trazi: "Najmanje 25 kontaktnih sati nastave na stranom jeziku na domaćem visokom učilištu.", izvor: "čl. 43. t. 13." },
              { oznaka: "A14", naziv: "Program cjeloživotnog obrazovanja", trazi: "Sudjelovanje u izvedbi prihvaćenog programa cjeloživotnog obrazovanja.", izvor: "čl. 43. t. 14." },
              { oznaka: "A15", naziv: "Održani sati nastave", trazi: "Samo za docenta: najmanje polovina standardne godišnje norme nastave.", izvor: "čl. 43. t. 15." }
            ],
            B: [
              { oznaka: "B1", naziv: "Izlaganja na znanstvenim skupovima", trazi: "Docent najmanje 4 izlaganja, od toga 2 međunarodna na stranom jeziku. Viša mjesta najmanje 5 nakon izbora, od toga 4 međunarodna.", izvor: "čl. 44. t. 1." },
              { oznaka: "B2", naziv: "Otvorena znanost", trazi: "Nakon prethodnog izbora najmanje 50 % radova za izbor u otvorenom pristupu ili javnom repozitoriju, uz načela FAIR.", izvor: "čl. 44. t. 2." },
              { oznaka: "B3", naziv: "Pozvana predavanja na međunarodnim skupovima", trazi: "Najmanje 3 pozvana ili plenarna predavanja na međunarodnim skupovima na stranom jeziku.", izvor: "čl. 44. t. 3." },
              { oznaka: "B4", naziv: "Uređivanje časopisa", trazi: "Urednik ili član uredništva znanstvenog časopisa najmanje godinu dana, ili gost urednik jednog broja.", izvor: "čl. 44. t. 4." },
              { oznaka: "B5", naziv: "Uređivanje zbornika ili zbirne knjige", trazi: "Urednik zbornika, zbirne knjige ili monografije, ili član uredništva najmanje dvaju takvih izdanja.", izvor: "čl. 44. t. 5." },
              { oznaka: "B6", naziv: "Recenziranje projekata", trazi: "Najmanje 1 recenzija kompetitivnog projekta, kao recenzent, izvjestitelj ili član panela.", izvor: "čl. 44. t. 6." },
              { oznaka: "B7", naziv: "Odbor međunarodnog skupa", trazi: "Član organizacijskog ili programskog odbora najmanje 3 međunarodna znanstvena skupa.", izvor: "čl. 44. t. 7." },
              { oznaka: "B8", naziv: "Popularizacija znanosti", trazi: "Najmanje 2 aktivnosti nakon prethodnog izbora koje je ovjerila ustanova.", izvor: "čl. 44. t. 8." },
              { oznaka: "B9", naziv: "Nagrada za znanstveni, nastavni ili stručni rad", trazi: "Inozemna nagrada ili istaknuta domaća nagrada.", izvor: "čl. 44. t. 9." },
              { oznaka: "B10", naziv: "Rad s gostujućim inozemnim doktorandima", trazi: "Domaćin inozemnom doktorandu ili poslijedoktorandu koji boravi najmanje mjesec dana.", izvor: "čl. 44. t. 10." },
              { oznaka: "B11", naziv: "Prijave kompetitivnih projekata", trazi: "Kao voditelj projekta ili radnog paketa 2 pozitivno ocijenjene prijave.", izvor: "čl. 44. t. 11." },
              { oznaka: "B12", naziv: "Nastava na poslijediplomskom studiju", trazi: "Nastava na najmanje jednom kolegiju poslijediplomskog studija.", izvor: "čl. 44. t. 12." },
              { oznaka: "B13", naziv: "Recenziranje znanstvenih radova", trazi: "Najmanje 5 recenziranih znanstvenih radova od prethodnog izbora.", izvor: "čl. 44. t. 13." }
            ],
            C: [
              { oznaka: "C1", naziv: "Čelna dužnost", trazi: "Najmanje polovina mandata na čelnoj dužnosti u visokom obrazovanju ili znanosti.", izvor: "čl. 45. t. 1." },
              { oznaka: "C2", naziv: "Sveučilišna tijela", trazi: "Imenovanje od najmanje godinu dana: pomoćnik ili savjetnik rektora, član Rektorskog zbora ili sveučilišnog tijela.", izvor: "čl. 45. t. 2." },
              { oznaka: "C3", naziv: "Vođenje tijela na sastavnici", trazi: "Najmanje jedan mandat: pomoćnik dekana, predsjednik odbora ili povjerenstva, predstavnik u senatu ili vijeću.", izvor: "čl. 45. t. 3." },
              { oznaka: "C4", naziv: "Vođenje tijela na institutu", trazi: "Mandat predsjednika ili potpredsjednika znanstvenog vijeća, ili godinu dana predsjednik odbora instituta.", izvor: "čl. 45. t. 4." },
              { oznaka: "C5", naziv: "Voditelj studija ili koordinator", trazi: "Najmanje jedan mandat od najmanje dvije godine, primjerice voditelj studija, ECTS ili Erasmus koordinator.", izvor: "čl. 45. t. 5." },
              { oznaka: "C6", naziv: "Članstvo u tijelima sastavnice", trazi: "Član dvaju odbora ili povjerenstava najmanje godinu dana, ili jednoga u dva mandata.", izvor: "čl. 45. t. 6." },
              { oznaka: "C7", naziv: "Članstvo u tijelima instituta", trazi: "Član dvaju odbora ili povjerenstava u najmanje jednom mandatu, ili jednoga u dva mandata.", izvor: "čl. 45. t. 7." },
              { oznaka: "C8", naziv: "Tijela za znanost i visoko obrazovanje", trazi: "Član međunarodnog, europskog ili nacionalnog tijela za znanost i visoko obrazovanje.", izvor: "čl. 45. t. 8." },
              { oznaka: "C9", naziv: "Savjetodavna tijela javne vlasti", trazi: "Imenovani ili izabrani član savjetodavnog ili radnog tijela javne vlasti.", izvor: "čl. 45. t. 9." },
              { oznaka: "C10", naziv: "Upravljačko tijelo udruženja", trazi: "Član upravljačkog tijela međunarodnog ili nacionalnog stručnog ili znanstvenog udruženja.", izvor: "čl. 45. t. 10." },
              { oznaka: "C11", naziv: "Nagrada akademske institucije", trazi: "Nagrada ili priznanje sveučilišta, sastavnice, instituta ili strukovne udruge.", izvor: "čl. 45. t. 11." },
              { oznaka: "C12", naziv: "Akreditacijska povjerenstva", trazi: "Član povjerenstva za akreditaciju ili vrednovanje visokog učilišta ili instituta.", izvor: "čl. 45. t. 12." },
              { oznaka: "C13", naziv: "Doprinos gospodarstvu i javnom sektoru", trazi: "Javno dostupni obrazovni resursi, tečajevi, rad na infrastrukturi ili osnivanje tvrtke.", izvor: "čl. 45. t. 13." }
            ]
          },
          reizbor: { ukupno: 1, samo_nakon_izbora: true },
          izvor: "čl. 41., tablica 22",
          reizbor_izvor: "čl. 41. st. 3.",
          recenzije: { oznaka: "B13", najmanje: { 1: 5, 2: 5, 3: 5, 4: 5 }, izvor: "čl. 44. t. 13." },
          /* Kriteriji koji se mogu prebrojati iz popisa s datumima u predmetu. Motor ih za sadašnje razdoblje broji sam.
             čl. 43. t. 1.: za docenta najmanje dva obranjena rada pod mentorstvom ili komentorstvom nakon doktorata,
             za viša radna mjesta najmanje tri nakon prethodnog izbora na radno mjesto. Ključ je razina radnog mjesta. */
          iz_popisa: {
            A1: { popis: "mentorstva", naziv_popisa: "mentorstava", najmanje: { 1: 2, 2: 3, 3: 3, 4: 3 }, izvor: "čl. 43. t. 1." }
          }
        },

        /* Opći kriteriji. čl. 4. */
        opci: {
          nastava_normi: { 2: 2.5, 3: 5, 4: 7.5 },        // st. 4. do 6., kumulativno
          nastava_normi_reizbor: 2.5,                     // st. 8., nakon prethodnog izbora
          nastava_izvor: "čl. 4. st. 4.",
          nastava_reizbor_izvor: "čl. 4. st. 8.",
          anketa_izvor: "čl. 4. st. 9.",
          croris_izvor: "čl. 4. st. 10.",
          nepuno_radno_vrijeme_izvor: "čl. 4. st. 13.",
          slobodno_mjesto_izvor: "čl. 4. st. 11.",
          nastupno_izvor: "čl. 4. st. 2.",
          doktorat_izvor: "Zakon, čl. 39. st. 3.",
          upisnik_izvor: "Zakon, čl. 39. st. 3.",
          dodatni_izvor: "Zakon, čl. 39. st. 1."
        }
      },

      /* ------------------------------------------------------------------ */
      prijelazni: {
        oznaka: "prijelazni",
        naziv: "Prijelazni kriteriji",
        izvor: "Kriteriji, čl. 98. st. 1., Prilog I. čl. 17. i 18., Prilog II.",

        /* Prilog I., čl. 17. st. 17. */
        bodovi: {
          a1_Q1: 2.0, a1_Q2: 2.0, a1_Q3: 1.0, a1_Q4: 1.0,
          a1_poglavlje: 1.0, a1_knjiga: 3.0,
          a2: 0.75, a2_knjiga: 2.25,
          a3: 0.5, a3_knjiga: 1.5
        },
        bodovi_izvor: "Prilog I., čl. 17. st. 17.",

        /* Prilog I., čl. 17. st. 12. Do tri autora cijeli rad, četiri ili pet polovina, više od pet B/N. */
        udio_autora: [
          { do_autora: 3, faktor: 1 },
          { do_autora: 5, faktor: 0.5 },
          { do_autora: 9999, podijeli_s_brojem_autora: true }
        ],
        udio_autora_izvor: "Prilog I., čl. 17. st. 12.",

        /* Prilog I., čl. 17. st. 18. Bodovi nakon izbora na prethodno radno mjesto. */
        izbor: {
          1: { kumulativno: null, nakon: { a1: 3, a2: 2, a3: 1 } },
          2: { kumulativno: null, nakon: { a1: 4, a2: 2, a3: 2 } },
          3: { kumulativno: null, nakon: { a1: 5, a2: 5, a3: 1 } },
          4: { kumulativno: null, nakon: { a1: 5, a2: 5, a3: 1 } }
        },
        izbor_izvor: "Prilog I., čl. 17. st. 18.",

        /* Prilog I., čl. 38. Za reizbor treba najmanje polovica razlike između uvjeta za sadašnje mjesto
           i uvjeta za prvo više mjesto, ostvarena nakon posljednjeg izbora odnosno reizbora.
           U društvenim znanostima uvjeti za više mjesto već su izraženi kao bodovi nakon prethodnog
           izbora (čl. 17. st. 18.), pa je razlika jednaka tom pragu. Motor polovicu primjenjuje na
           bodove po skupinama i na posebne uvjete polja, a broj radova zaokružuje naviše.
           To je radno tumačenje. Propis ne kaže kako se polovica primjenjuje na pojedini uvjet. */
        reizbor_razlika: { udio: 0.5, izvor: "Prilog I., čl. 38.", tumacenje: "Polovica uvjeta za prvo više mjesto primijenjena je na bodove svake skupine i na posebne uvjete polja, a broj radova zaokružen je naviše. Ograničenja istog časopisa i uredničke uloge računaju se od punog praga za više mjesto. Propis ne kaže kako se polovica primjenjuje na pojedini uvjet, pa je ovo radno tumačenje koje potvrđuje povjerenstvo." },
        reizbor_izvor: "Prilog I., čl. 38. i čl. 17. st. 18.",

        prijenos_viska_izvor: "Prilog I., čl. 17. st. 9.",

        /* Što se uopće smije bodovati. Prilog I., čl. 17. st. 2., 8., 10., 16. i 19. */
        rad: {
          recenzija_obvezna: true, recenzija_izvor: "Prilog I., čl. 17. st. 2.",
          prihvaceni_najvise: 1, prihvaceni_izvor: "Prilog I., čl. 17. st. 16.",
          jedan_po_svesku_izvor: "Prilog I., čl. 17. st. 8. i 10.",
          /* Prilog I. u čl. 17. st. 8. ne kaže izričito da knjiga mora biti objavljena. Primijenjeno je pravilo iz
             čl. 30. st. 10., jer se prihvaćeni rad prema st. 16. priznaje na temelju potvrde uredništva. Radno tumačenje. */
          objava_obvezna: ["knjiga"], objava_obvezna_izvor: "Radno tumačenje prema čl. 30. st. 10. Prilog I., čl. 17. st. 8. to ne kaže izričito.",
          ranije_bodovan_izvor: "Prilog I., čl. 17. st. 19."
        },

        /* Posebni uvjeti polja ekonomija. Prilog I., čl. 18. */
        polje: {
          wos_scopus_bodovi_nakon: 2,           // st. 2., časopisi u WoSCC-u ili Scopusu, bez zamjene
          samostalni_radovi_nakon: { 1: 1, 2: 2, 3: 2, 4: 2 },   // st. 3.
          izvor: "Prilog I., čl. 18."
        },
        hrvatski_rad_nakon: 1,                  // Prilog I., čl. 17. st. 14.
        hrvatski_rad_izvor: "Prilog I., čl. 17. st. 14.",

        ogranicenja: {
          /* Stavak 10. govori o istom časopisu i o istom skupu u različitim godinama, pa obuhvaća članke i radove u zbornicima.
             Knjige i poglavlja nisu pod njim. */
          isti_casopis: { udio: 0.5, osnovica: "nakon_skupina", izuzete_kategorije: ["a1_Q1", "a1_Q2"], vrste: ["clanak"], zbornici: true, izvor: "Prilog I., čl. 17. st. 10.",
            opseg: "Vrijedi za članke u istom časopisu i za radove s istog skupa u različitim godinama. Knjige i poglavlja nisu pod ovim ograničenjem." },
          urednik: { udio: 1 / 3, osnovica: "nakon_ukupno", izvor: "Prilog I., čl. 17. st. 11." }
        },

        /* Prilog II., tablica 1. Minimalni broj posebnih uvjeta po skupinama. */
        doprinosi: {
          tumacenje: "Broje se različiti uvjeti. Uvjet ostvaren i prije i nakon prethodnog izbora broji se jednom. To je radno tumačenje koje potvrđuje povjerenstvo.",
          /* Popis posebnih uvjeta Rektorskog zbora za odabir u aplikaciji. Nazivi i uvjeti su sažeti vlastitim riječima, prijepis 2. 12. 2026.
             Mjerodavan je tekst propisa: Prilog II., čl. 2. */
          popis_napomena: "Nazivi i uvjeti u popisu su sažeti. Mjerodavan je tekst propisa, a ispunjenje utvrđuje povjerenstvo.",
          popis: {
            A: [
              { oznaka: "A1", naziv: "Mentorstvo završnih i diplomskih radova", trazi: "Docent najmanje 2 obranjena rada. Viša mjesta najmanje 5 nakon prethodnog izbora.", izvor: "Prilog II., čl. 2., A. t. 1." },
              { oznaka: "A2", naziv: "Rad u koautorstvu sa studentom", trazi: "Najmanje 1 rad sa studentom iz teme njegova rada. Viša mjesta nakon prethodnog izbora.", izvor: "Prilog II., čl. 2., A. t. 2." },
              { oznaka: "A3", naziv: "Usavršavanje u struci ili nastavi", trazi: "Docent najmanje 3 mjeseca. U inozemstvu: izvanredni 6, redoviti 9 mjeseci, trajni izbor godinu dana.", izvor: "Prilog II., čl. 2., A. t. 3." },
              { oznaka: "A4", naziv: "Knjiga, udžbenik ili priručnik", trazi: "Autor ili koautor znanstvene knjige, udžbenika ili priručnika. Viša mjesta nakon prethodnog izbora.", izvor: "Prilog II., čl. 2., A. t. 4." },
              { oznaka: "A5", naziv: "Inoviranje nastavnog sadržaja", trazi: "Novi program, novi kolegij, recenzirani e-materijali ili nove metode, uz odobrenje.", izvor: "Prilog II., čl. 2., A. t. 5." },
              { oznaka: "A6", naziv: "Mentorstvo doktorskih radova", trazi: "Samo viša mjesta: najmanje 1 obranjen doktorat nakon prethodnog izbora.", izvor: "Prilog II., čl. 2., A. t. 6." },
              { oznaka: "A7", naziv: "Rad u koautorstvu s doktorandom", trazi: "Samo viša mjesta: najmanje 1 rad s doktorandom iz teme doktorata nakon prethodnog izbora.", izvor: "Prilog II., čl. 2., A. t. 7." },
              { oznaka: "A8", naziv: "Recenziranje studijskog programa", trazi: "Najmanje 1 program kao recenzent ili član povjerenstva za reakreditaciju.", izvor: "Prilog II., čl. 2., A. t. 8." },
              { oznaka: "A9", naziv: "Recenziranje knjige ili udžbenika", trazi: "Najmanje 1 recenzija znanstvene knjige, udžbenika ili priručnika. Viša mjesta nakon prethodnog izbora.", izvor: "Prilog II., čl. 2., A. t. 9." },
              { oznaka: "A10", naziv: "Koordiniranje suradnje s nastavnim bazama", trazi: "Institucionalna koordinacija suradnje s nastavnim bazama ili mrežama.", izvor: "Prilog II., čl. 2., A. t. 10." }
            ],
            B: [
              { oznaka: "B1", naziv: "Izlaganja na znanstvenim skupovima", trazi: "Docent najmanje 3 izlaganja. Viša mjesta najmanje 5 nakon prethodnog izbora, od toga 2 međunarodna.", izvor: "Prilog II., čl. 2., B. t. 1." },
              { oznaka: "B2", naziv: "Pozvano predavanje na međunarodnom skupu", trazi: "Najmanje 1 pozvano predavanje. Viša mjesta nakon prethodnog izbora.", izvor: "Prilog II., čl. 2., B. t. 2." },
              { oznaka: "B3", naziv: "Sudjelovanje u znanstvenim projektima", trazi: "Docent novak ili istraživač na financiranom projektu. Viša mjesta voditelj takvog projekta.", izvor: "Prilog II., čl. 2., B. t. 3." },
              { oznaka: "B4", naziv: "Centri izvrsnosti i kompetitivni projekti", trazi: "Voditelj ili suradnik u centru izvrsnosti, europskom ili međunarodnom projektu ili projektu HRZZ-a.", izvor: "Prilog II., čl. 2., B. t. 4." },
              { oznaka: "B5", naziv: "Uređivanje zbornika", trazi: "Najmanje 1 zbornik sa skupa, zbirna knjiga ili posebni broj časopisa kao gost urednik.", izvor: "Prilog II., čl. 2., B. t. 5." },
              { oznaka: "B6", naziv: "Recenziranje članaka", trazi: "Docent najmanje 3 članka. Viša mjesta najmanje 5 nakon prethodnog izbora.", izvor: "Prilog II., čl. 2., B. t. 6." },
              { oznaka: "B7", naziv: "Recenziranje projekata", trazi: "Najmanje 1 kompetitivni projekt kao recenzent ili izvjestitelj.", izvor: "Prilog II., čl. 2., B. t. 7." },
              { oznaka: "B8", naziv: "Odbor znanstvenog skupa", trazi: "Član odbora međunarodnog skupa s članovima iz triju država, ili predsjednik odbora domaćeg skupa.", izvor: "Prilog II., čl. 2., B. t. 8." },
              { oznaka: "B9", naziv: "Stručni radovi", trazi: "Najmanje 3 stručna rada. Viša mjesta nakon prethodnog izbora.", izvor: "Prilog II., čl. 2., B. t. 9." },
              { oznaka: "B10", naziv: "Nagrada ili priznanje za rad", trazi: "Najmanje 1 međunarodna ili istaknuta domaća nagrada.", izvor: "Prilog II., čl. 2., B. t. 10." },
              { oznaka: "B11", naziv: "Popularizacija znanosti", trazi: "Sudjelovanje u aktivnosti popularizacije znanosti.", izvor: "Prilog II., čl. 2., B. t. 11." }
            ],
            C: [
              { oznaka: "C1", naziv: "Čelna dužnost", trazi: "Čelna dužnost na visokom učilištu ili u strukovnoj ili znanstvenoj udruzi.", izvor: "Prilog II., čl. 2., C. t. 1." },
              { oznaka: "C2", naziv: "Voditelj ustrojbene jedinice", trazi: "Voditelj odsjeka, odjela, centra, zavoda ili katedre.", izvor: "Prilog II., čl. 2., C. t. 2." },
              { oznaka: "C3", naziv: "Sveučilišna tijela", trazi: "Najmanje jedan mandat u sveučilišnom tijelu ili kao voditelj tijela na sastavnici.", izvor: "Prilog II., čl. 2., C. t. 3." },
              { oznaka: "C4", naziv: "Sveučilišni razvojni projekti", trazi: "Voditelj ili suradnik na razvojnom ili stručnom projektu za prijenos znanja.", izvor: "Prilog II., čl. 2., C. t. 4." },
              { oznaka: "C5", naziv: "Alumni udruge", trazi: "Član sveučilišnog tijela alumni udruge ili voditelj alumni udruge na sastavnici.", izvor: "Prilog II., čl. 2., C. t. 5." },
              { oznaka: "C6", naziv: "Program cjeloživotnog obrazovanja", trazi: "Sudjelovanje u izradi ili izvedbi prihvaćenog programa, kao voditelj povjerenstva.", izvor: "Prilog II., čl. 2., C. t. 6." },
              { oznaka: "C7", naziv: "Prijenos znanja i tehnologije", trazi: "Sudjelovanje u izradi ili izvedbi programa prijenosa znanja i tehnologije.", izvor: "Prilog II., čl. 2., C. t. 7." },
              { oznaka: "C8", naziv: "Tijela za znanost i visoko obrazovanje", trazi: "Član međunarodnog ili nacionalnog tijela, primjerice matičnog odbora ili akreditacijskog savjeta.", izvor: "Prilog II., čl. 2., C. t. 8." },
              { oznaka: "C9", naziv: "Uredništvo časopisa", trazi: "Najmanje tri godine član uredništva znanstvenog ili stručnog časopisa.", izvor: "Prilog II., čl. 2., C. t. 9." },
              { oznaka: "C10", naziv: "Nagrada akademske institucije", trazi: "Nagrada ili priznanje sveučilišta, sastavnice ili strukovne ili znanstvene udruge.", izvor: "Prilog II., čl. 2., C. t. 10." }
            ]
          },
          izbor: {
            1: { ukupno: 2, A: 1, B: 1, C: 0 },
            2: { ukupno: 4, A: 2, B: 2, C: 0 },
            3: { ukupno: 7, A: 3, B: 3, C: 1 },
            4: { ukupno: 10, A: 4, B: 4, C: 2 }
          },
          reizbor: { ukupno: 1, samo_nakon_izbora: true },
          izvor: "Prilog II., čl. 1., tablica 1",
          reizbor_izvor: "Prilog II., čl. 3.",
          recenzije: { oznaka: "B6", najmanje: { 1: 3, 2: 5, 3: 5, 4: 5 }, izvor: "Prilog II., čl. 2., B. t. 6." },
          /* Prilog II., čl. 2., A. t. 1.: za docenta najmanje dva obranjena rada, za viša radna mjesta
             najmanje pet nakon izbora na prethodno znanstveno-nastavno radno mjesto. */
          iz_popisa: {
            A1: { popis: "mentorstva", naziv_popisa: "mentorstava", najmanje: { 1: 2, 2: 5, 3: 5, 4: 5 }, izvor: "Prilog II., čl. 2., A. t. 1." }
          }
        },

        /* Opći kriteriji iz čl. 4. vrijede i ovdje. Prilozi zamjenjuju samo glave II. do IV. */
        opci: {
          nastava_normi: { 2: 2.5, 3: 5, 4: 7.5 },
          nastava_normi_reizbor: 2.5,
          nastava_izvor: "čl. 4. st. 4.",
          nastava_reizbor_izvor: "čl. 4. st. 8.",
          anketa_izvor: "čl. 4. st. 9.",
          croris_izvor: "čl. 4. st. 10.",
          nepuno_radno_vrijeme_izvor: "čl. 4. st. 13.",
          slobodno_mjesto_izvor: "čl. 4. st. 11.",
          nastupno_izvor: "čl. 4. st. 2.",
          doktorat_izvor: "Zakon, čl. 39. st. 3.",
          upisnik_izvor: "Zakon, čl. 39. st. 3.",
          dodatni_izvor: "Zakon, čl. 39. st. 1."
        }
      }
    },

    /* Putovi koje Zakon otvara. Motor iz odgovora na pet pitanja bira koji vrijede. */
    putovi: {
      visi_redovni: {
        oznaka: "visi_redovni", redni: "01", rezim: "redovni", vrsta: "izbor",
        naziv: "Izbor na više radno mjesto, redovni kriteriji",
        izvor: "Zakon, čl. 43. · Kriteriji, čl. 4., 30.–31. i 41."
      },
      visi_prijelazni: {
        oznaka: "visi_prijelazni", redni: "02", rezim: "prijelazni", vrsta: "izbor",
        naziv: "Izbor na više radno mjesto, prijelazni kriteriji",
        izvor: "Kriteriji, čl. 98. st. 1. · Prilog I., čl. 17.–18. · Prilog II."
      },
      reizbor: {
        oznaka: "reizbor", redni: "03", rezim: "redovni", vrsta: "reizbor",
        naziv: "Reizbor na postojeće radno mjesto",
        izvor: "Zakon, čl. 42. · Kriteriji, čl. 31. st. 3. i čl. 41. st. 3."
      },
      /* čl. 98. st. 1. dopušta prijelazne kriterije i u reizboru docenta, izvanrednog i redovitog profesora. */
      reizbor_prijelazni: {
        oznaka: "reizbor_prijelazni", redni: "04", rezim: "prijelazni", vrsta: "reizbor",
        naziv: "Reizbor na postojeće radno mjesto, prijelazni kriteriji",
        izvor: "Zakon, čl. 42. · Kriteriji, čl. 98. st. 1. · Prilog I., čl. 38. · Prilog II., čl. 3."
      },
      natjecaj: {
        oznaka: "natjecaj", redni: "05", rezim: "redovni", vrsta: "natjecaj",
        naziv: "Natječaj za slobodno radno mjesto",
        izvor: "Zakon, čl. 40. · Kriteriji, čl. 4. st. 11."
      },
      /* čl. 98. st. 1. prijelazne kriterije na slobodnom mjestu dopušta samo za docenta. */
      natjecaj_prijelazni: {
        oznaka: "natjecaj_prijelazni", redni: "06", rezim: "prijelazni", vrsta: "natjecaj", samo_ciljno: ["docent"],
        naziv: "Natječaj za slobodno radno mjesto docenta, prijelazni kriteriji",
        izvor: "Zakon, čl. 40. · Kriteriji, čl. 98. st. 1. · Prilog I., čl. 17.–18. · Prilog II."
      }
    },

    /* Što je provjereno na stvarnom predmetu. Sve ostalo prepisano je iz istih tablica i nosi oznaku neprovjereno. */
    provjereno: [
      { put: "visi_redovni", sadasnje: "docent", ciljno: "izvanredni" },
      { put: "visi_prijelazni", sadasnje: "docent", ciljno: "izvanredni" },
      { put: "reizbor", sadasnje: "docent" }
    ],
    /* Postupci i iznimke koje propis poznaje, a aplikacija ih ne računa. Prikazuju se uz pronađene putove.
       vrijedi_za  putovi uz koje se stavka prikazuje. Bez toga se prikazuje uvijek kad je ijedan put otvoren.
       uvijek      prikazuje se i izvan prijelaznog razdoblja. Bez toga samo dok prijelazni kriteriji vrijede. */
    nije_uneseno: [
      { naziv: "Ugovor o radu na temelju već donesene odluke matičnog odbora o izboru na naslovno radno mjesto iste razine i polja", izvor: "Zakon, čl. 40. st. 15. i čl. 43. st. 12.", uvijek: true },
      { naziv: "Uračunavanje razdoblja provedenog na radnom mjestu iste razine i polja na drugoj ustanovi, na zahtjev pristupnika", izvor: "Zakon, čl. 43. st. 14.", vrijedi_za: ["visi_redovni", "visi_prijelazni"], uvijek: true },
      { naziv: "Pokretanje reizbora u roku od 30 dana kad kriteriji za više radno mjesto nisu ispunjeni", izvor: "Zakon, čl. 43. st. 13.", vrijedi_za: ["visi_redovni", "visi_prijelazni"], uvijek: true },
      { naziv: "Postupci pokrenuti prije 29. 4. 2026., koji se dovršavaju prema propisima koji su tada vrijedili", izvor: "Kriteriji, čl. 98. st. 7.", uvijek: true },
      { naziv: "Norma nastave čelnika i osoba na upravljačkim dužnostima, koja se utvrđuje u postotku prema kolektivnom ugovoru ili ugovoru o radu", izvor: "Kriteriji, čl. 4. st. 12.", vrijedi_za: ["visi_redovni", "visi_prijelazni", "reizbor", "reizbor_prijelazni", "natjecaj"], uvijek: true },
      { naziv: "Rad iz doktorata po skandinavskom modelu i knjiga nastala iz doktorata, koja se boduje uz najmanje 30 % novog teksta", izvor: "Kriteriji, čl. 30. st. 14.", vrijedi_za: ["visi_redovni", "reizbor", "natjecaj"], uvijek: true },
      { naziv: "Radovi predani prije 29. 4. 2026. u zbornike i znanstvene knjige u izdanju HAZU-a, koji se vrednuju kao radovi a1", izvor: "Kriteriji, čl. 98. st. 5.", uvijek: true },
      { naziv: "Izuzeće od rada na hrvatskom jeziku za pristupnike koji su prije izbora radili u inozemstvu", izvor: "Prilog I., čl. 17. st. 15.", vrijedi_za: ["visi_prijelazni", "reizbor_prijelazni", "natjecaj_prijelazni"] }
    ],

    /* Popis područja za pronalazak puta. Samo je jedno područje uneseno kao pravila. */
    katalog_podrucja: [
      { sifra: "1", naziv: "Prirodne znanosti", mjera: "Broj radova po poljima, matematika u bodovima A i B", izvor: "Tablice 2 i 6", uneseno: false },
      { sifra: "2", naziv: "Tehničke znanosti", mjera: "Radovi, projekti i patenti jednake vrijednosti u skupinama A, B i C", izvor: "Tablica 7", uneseno: false },
      { sifra: "3", naziv: "Biomedicina i zdravstvo", mjera: "Broj radova", izvor: "Tablica 3", uneseno: false },
      { sifra: "4", naziv: "Biotehničke znanosti", mjera: "Bodovi a1, a2 i a3 uz dodatak za glavnog autora", izvor: "Tablice 9 do 12", uneseno: false },
      { sifra: "5", naziv: "Društvene znanosti", mjera: "Bodovi a1, a2 i a3, uz radove glavnog ili samostalnog autora", izvor: "Tablice 14 i 15", uneseno: true,
        polja: [
          { sifra: "5.01", naziv: "Ekonomija", uneseno: true },
          { sifra: "5.02", naziv: "Pravo", uneseno: false },
          { sifra: "5.03", naziv: "Politologija", uneseno: false },
          { sifra: "5.04", naziv: "Informacijske znanosti", uneseno: false },
          { sifra: "5.05", naziv: "Komunikacijske znanosti", uneseno: false },
          { sifra: "5.06", naziv: "Sociologija", uneseno: false },
          { sifra: "5.07", naziv: "Psihologija", uneseno: false },
          { sifra: "5.08", naziv: "Pedagogija", uneseno: false },
          { sifra: "5.09", naziv: "Edukacijsko-rehabilitacijske znanosti", uneseno: false },
          { sifra: "5.10", naziv: "Logopedija", uneseno: false },
          { sifra: "5.11", naziv: "Kineziologija", uneseno: false },
          { sifra: "5.12", naziv: "Demografija", uneseno: false },
          { sifra: "5.13", naziv: "Socijalne djelatnosti", uneseno: false },
          { sifra: "5.14", naziv: "Interdisciplinarne društvene znanosti", uneseno: false }
        ] },
      { sifra: "6", naziv: "Humanističke znanosti", mjera: "Broj radova korigiran brojem autora i skupinom rada", izvor: "Tablica 17", uneseno: false },
      { sifra: "U", naziv: "Umjetničko područje", mjera: "Umjetnički kriteriji po vrsti radnog mjesta", izvor: "Dio treći", uneseno: false },
      { sifra: "I", naziv: "Interdisciplinarno područje", mjera: "Kombinacija dvaju ili triju polja", izvor: "Dio drugi, poglavlje VI.", uneseno: false }
    ]
  };

  /* U pregledniku se pravila upisuju i u popis svih učitanih pravila, iz kojeg registar bira ona za polje iz predmeta.
     Prva učitana datoteka ostaje zadana i daje zajednički katalog područja. */
  if (typeof module !== "undefined" && module.exports) { module.exports = pravila; }
  else { root.ZVANJE = root.ZVANJE || {}; root.ZVANJE.pravila = root.ZVANJE.pravila || pravila; (root.ZVANJE.sva_pravila = root.ZVANJE.sva_pravila || []).push(pravila); }
})(typeof window !== "undefined" ? window : globalThis);
