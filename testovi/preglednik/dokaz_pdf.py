"""Dokazi u PDF-u moraju biti čitljivi i bez mreže. Samo izmišljeni podaci."""
from pathlib import Path
import re
from playwright.sync_api import sync_playwright


def provjeri(browser):
    stranica = browser.new_page()
    mreza = []
    stranica.on('request', lambda r: mreza.append(r.url) if r.url.startswith(('http:', 'https:')) else None)
    stranica.route(re.compile('^https?://'), lambda r: r.abort())
    repo = Path(__file__).resolve().parents[2]
    stranica.goto((repo / 'index.html').as_uri())
    assert stranica.evaluate('typeof ZVANJE.dokazPdf?.izradi === "function"')
    nalazi = stranica.evaluate(r"""async () => {
      const zapis={
        verzija:1,potvrdjeno:true,oznaka:'A1',naziv:'Mentorstvo diplomskih radova',
        trazi:'Najmanje dva obranjena rada.',propis:'čl. 1.',rezim:'redovni',
        ime:'Željka Čolić',ustanova:'Sveučilište Primjer',naslov:'Raspored obrana',
        url:'https://example.org/rok-(ljeto)?x=1&y=2',vrsta:'web',
        datoteka:'Snimka-A1.txt',sha256:'0123456789abcdef'.repeat(4),
        dohvaceno:'2026-12-21T17:51:34.112Z',potvrdjeno_u:'2026-12-22T11:25:42.457Z',
        isjecak:'Đurđica Šarić obranila je diplomski rad. Mentorica je Željka Čolić.',
        obrazlozenje:'U izvatku se navodi moje mentorstvo.',potpun:false,nakon_izbora:true
      };
      async function izradi(izmjene) {
        const pdf=await ZVANJE.dokazPdf.izradi({...zapis,...izmjene});
        const s=await pdf.text();
        return {
          valjan:pdf.type==='application/pdf' && s.startsWith('%PDF-') && !s.includes('/JavaScript'),
          stranica:Number(s.match(/\/Type \/Pages \/Count (\d+)/)[1]),
          veze:[...s.matchAll(/\/URI <([a-f0-9]+)>/g)].map(m=>m[1]),
          tekst:(await ZVANJE.citanje.readPdf(pdf,{maxPages:12})).replace(/\s+/g,' ')
        };
      }
      let odbijeno=false;
      try { await izradi({potvrdjeno:false}); } catch (e) { odbijeno=e.message.includes('potvrdite'); }
      const kratko=await izradi({});
      const dugo=await izradi({
        isjecak:(zapis.isjecak+'\n').repeat(19)+'Kraj izvatka.',
        obrazlozenje:zapis.obrazlozenje.repeat(22)+' Kraj obrazloženja.',
        potpun:true,url:zapis.url+'&k='+'a'.repeat(600)
      });
      const dokument=await izradi({
        vrsta:'datoteka',oznaka:'B13',url:'',naslov:'privatno/potvrda.pdf',
        datoteka:'privatno/potvrda.pdf',potpun:'false',nakon_izbora:false
      });
      const pdf=await izradi({vrsta:'pdf',oznaka:'C2',datoteka:'Potvrda-C2.pdf'});
      const nastava=await izradi({podrucje:'opci',oznaka:'nastava',naziv:'Izvedena nastava',
        isjecak:'Željka Čolić ostvarila je ukupno 3,5 godišnjih normi.',
        obrazlozenje:'Kumulativno 3,5 normi. Nakon posljednjeg izbora 1,5 normi.'});
      const odluka=await izradi({podrucje:'opci',oznaka:'datum_pokretanja',naziv:'Odluka o pokretanju',
        isjecak:'Postupak je pokrenut 1. 9. 2026.',obrazlozenje:'1. 9. 2026.'});
      const obrana=await izradi({podrucje:'mentorstvo',oznaka:'mentorstvo',naziv:'Obrana diplomskog rada',
        obrazlozenje:'Studentica Đurđica Šarić, mentorica Željka Čolić.',potpun:true});
      const projekt=await izradi({podrucje:'horizontalni',oznaka:'H1',naziv:'Članstvo u projektnom timu',
        isjecak:'Željka Čolić bila je članica projekta.',obrazlozenje:'Članstvo u timu projekta.',potpun:true});
      for (const [podrucje,oznaka] of [['mentorstvo','nastava'],['opci','A1'],['horizontalni','H9'],['drugo','H1']]) {
        let odbijeno=false;
        try { await izradi({podrucje,oznaka}); } catch (e) { odbijeno=e.message.includes('potvrdite'); }
        if (!odbijeno) throw Error('Neispravan zapis '+oznaka);
      }
      window.CompressionStream=undefined;
      const rucno=await izradi({ime:'',url:'javascript:alert(1)',vrsta:'tekst',rezim:'prijelazni'});
      return {odbijeno,kratko,dugo,rucno,dokument,pdf,nastava,odluka,obrana,projekt};
    }""")
    assert nalazi['odbijeno']
    kratko, dugo, rucno = nalazi['kratko'], nalazi['dugo'], nalazi['rucno']
    dokument, pdf = nalazi['dokument'], nalazi['pdf']
    assert all(n['valjan'] for n in [kratko, dugo, rucno, dokument, pdf])
    assert kratko['stranica'] == 1 and dugo['stranica'] > 1
    url = 'https://example.org/rok-(ljeto)?x=1&y=2'
    assert kratko['veze'] == [url.encode().hex()]
    assert len(dugo['veze']) > 1 and set(dugo['veze']) == {(url + '&k=' + 'a'*600).encode().hex()}
    for fraza in ['A1', 'Željka Čolić', 'Đurđica Šarić', 'Najmanje dva obranjena rada.',
                  'U izvatku se navodi moje mentorstvo.', '17:51:34 UTC', '11:25:42 UTC',
                  'ostaje za provjeru', 'Snimka-A1.txt', '0123456789abcdef'*4]:
        assert fraza in kratko['tekst'], fraza
    for fraza in ['Kraj izvatka.', 'Kraj obrazloženja.', 'ispunjen u cijelosti']:
        assert fraza in dugo['tekst'], fraza
    assert not rucno['veze'] and 'javascript:' not in rucno['tekst']
    assert 'Aplikacija nije dohvatila stranicu.' in rucno['tekst']
    assert 'Ime nije uneseno' in rucno['tekst'] and 'Prijelazni kriteriji' in rucno['tekst']
    assert not dokument['veze'] and 'privatno' not in dokument['tekst']
    assert 'Priložena datoteka' in dokument['tekst'] and 'potvrda.pdf' in dokument['tekst']
    assert 'ostaje za provjeru' in dokument['tekst'] and 'nije označeno' in dokument['tekst']
    assert 'PDF s javne poveznice' in pdf['tekst'] and pdf['veze'] == kratko['veze']
    for vrsta in ['nastava', 'odluka', 'obrana', 'projekt']:
        rezultat = nalazi[vrsta]
        assert rezultat['valjan'] and rezultat['stranica'] == 1
        assert rezultat['veze'] == kratko['veze']
        assert 'DOKAZ O DOPRINOSU' not in rezultat['tekst']
        assert 'Ostvareno nakon posljednjeg izbora' not in rezultat['tekst']
    assert 'Nakon posljednjeg izbora 1,5 normi' in nalazi['nastava']['tekst']
    assert 'Ispunjenost ostaje za provjeru' in nalazi['nastava']['tekst']
    assert 'potvrđuje datum pokretanja postupka' in nalazi['odluka']['tekst']
    assert 'datum_pokretanja' not in nalazi['odluka']['tekst']
    assert 'potvrđuje podatke o obrani rada' in nalazi['obrana']['tekst']
    assert 'ispunjenje kriterija' not in nalazi['obrana']['tekst']
    assert 'H1' in nalazi['projekt']['tekst'] and 'ispunjenje kriterija' in nalazi['projekt']['tekst']
    assert not mreza, mreza


if __name__ == '__main__':
    with sync_playwright() as pw:
        try:
            browser = pw.chromium.launch(channel='chrome', headless=True)
        except Exception:
            browser = pw.chromium.launch(headless=True)
        try:
            provjeri(browser)
            print('Dokazi o doprinosima, nastavi, općim uvjetima i obranama u PDF-u · prošlo')
        finally:
            browser.close()
