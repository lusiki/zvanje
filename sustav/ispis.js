/* Pregled Word nacrta koji je izradila aplikacija. Tekst i tablice ostaju u pregledniku. */
(function (Z) {
  "use strict";
  const ns = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
  const first = (node,key) => node?.getElementsByTagNameNS(ns,key)[0];
  const val = (node,key="val") => node?.getAttributeNS(ns,key);
  const on = node => node && !["0","false","off"].includes(val(node));
  const make = tag => document.createElement(tag);

  function paragraph(xml) {
    const props = first(xml,"pPr");
    const level = /^Heading([1-6])$/i.exec(val(first(props,"pStyle")))?.[1];
    const p = make(level ? "h" + level : "p");
    // Oznake ostaju podaci dok se u zasebnom prikazu ne utvrdi stvarna stranica.
    const anchors = Array.from(xml.getElementsByTagNameNS(ns,"bookmarkStart"),b=>val(b,"name")).filter(Z.stranice.oznaka);
    if (anchors.length) p.dataset.oznake = anchors.join(" ");
    if (on(first(props,"pageBreakBefore"))) p.classList.add("ispis-nova");
    if (on(first(props,"keepNext"))) p.classList.add("ispis-vezi");
    if (first(xml,"fldSimple")) {
      p.classList.add("ispis-sadrzaj");
      const link = Z.stranice.polje(val(first(xml,"fldSimple"),"instr"));
      if (link) p.dataset.stranica = link;
      if (+val(first(props,"ind"),"left") > 0) p.style.paddingLeft = "12pt";
    }
    const align = val(first(props,"jc"));
    if (align === "center" || align === "right") p.style.textAlign = align;
    const before = +val(first(props,"spacing"),"before");
    if (before >= 600 && before <= 2500) p.style.marginTop = before / 20 + "pt";
    for (const run of xml.getElementsByTagNameNS(ns,"r")) {
      const text = Array.from(run.children, el => el.localName === "t" ? el.textContent : el.localName === "br" ? "\n" : "").join("");
      if (!text || text === "\t") continue;
      // U pregledu otvaramo samo javnu HTTPS adresu ispisanu kao poveznicu u samom nacrtu.
      const link = run.parentElement;
      const url = link?.localName === "hyperlink" &&
        link.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships","id") &&
        Z.dokazIzvoz?.adresa(text);
      const span = make(url ? "a" : "span");
      if (link?.localName === "hyperlink" && Z.stranice.oznaka(val(link,"anchor"))) span.dataset.veza = val(link,"anchor");
      if (url) {
        span.href = url;
        span.target = "_blank";
        span.rel = "noopener noreferrer";
      }
      span.textContent = text;
      if (on(first(run,"b"))) span.style.fontWeight = "bold";
      if (on(first(run,"i"))) span.style.fontStyle = "italic";
      if (first(run,"highlight")) span.className = "ispis-dopuna";
      const size = +val(first(run,"sz"));
      if (!level && size >= 26 && size <= 36) span.style.fontSize = size / 2 + "pt";
      p.append(span);
    }
    return p;
  }

  function table(xml) {
    const t = make("table");
    const widths = Array.from(xml.getElementsByTagNameNS(ns,"gridCol"), c => +val(c,"w"));
    const total = widths.reduce((a,b) => a+b,0);
    if (total > 0) {
      const cols = make("colgroup");
      widths.forEach(w => {
        const col = make("col");
        col.style.width = w / total * 100 + "%";
        cols.append(col);
      });
      t.append(cols);
    }
    const rows = Array.from(xml.getElementsByTagNameNS(ns,"tr"));
    const header = on(first(rows[0],"tblHeader"));
    const body = t.createTBody();
    rows.forEach((row,i) => {
      const head = header && i === 0;
      const tr = (head ? t.createTHead() : body).insertRow();
      if (on(first(row,"cantSplit"))) tr.className = "ispis-cijeli";
      Array.from(row.getElementsByTagNameNS(ns,"tc")).forEach((cell,j) => {
        const label = !header && j === 0;
        const td = make(head || label ? "th" : "td");
        if (head || label) td.scope = head ? "col" : "row";
        for (const p of cell.getElementsByTagNameNS(ns,"p")) td.append(paragraph(p));
        tr.append(td);
      });
    });
    return t;
  }

  async function open(blob) {
    if (document.getElementById("ispis")) return;
    const part = (await JSZip.loadAsync(blob)).file("word/document.xml");
    if (!part || part._data.uncompressedSize > 32*1024*1024) throw Error("Za ovaj nacrt upotrijebite ispis iz Worda.");
    const body = first(new DOMParser().parseFromString(await part.async("string"),"application/xml"),"body");
    if (!body?.childElementCount) throw Error("Nacrt se ne može prikazati.");
    if (document.getElementById("ispis")) return;
    const dialog = make("dialog");
    dialog.id = "ispis";
    dialog.setAttribute("aria-labelledby","ispis-naslov");
    dialog.innerHTML = `
      <header>
        <div><h2 id="ispis-naslov">Pregled za ispis</h2>
          <p class="tekst">Za PDF odaberite „Spremi kao PDF” u prozoru ispisa. Raspored stranica može se razlikovati od Worda.</p></div>
        <div class="gumbi">
          <button type="button" class="gumb" id="ispis-a4" aria-pressed="false">Pregled A4</button>
          <button type="button" class="gumb puni" id="ispis-pdf" autofocus>Ispiši ili spremi PDF</button>
          <button type="button" class="gumb" id="ispis-zatvori">Zatvori</button>
        </div>
        <p id="ispis-poruka" class="tekst" role="status"></p>
        <div id="ispis-kretanje" hidden>
          <select id="ispis-skok" aria-label="Idi na odjeljak"></select>
          <button type="button" class="gumb mali" id="ispis-mjera" aria-pressed="false">Povećaj</button>
        </div>
      </header>
      <article id="ispis-list" lang="hr" aria-label="Nacrt izvješća"></article>`;
    const list = dialog.querySelector("article");
    for (const block of body.children) {
      if (block.localName === "p") list.append(paragraph(block));
      if (block.localName === "tbl") list.append(table(block));
    }
    Z.stranice.povezi(dialog, list);
    dialog.querySelector("#ispis-zatvori").onclick = () => dialog.close();
    dialog.onclose = () => dialog.remove();
    document.body.append(dialog);
    dialog.showModal();
  }
  Z.ispis = {open};
})(window.ZVANJE);
