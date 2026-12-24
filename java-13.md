# RideShare · Java 13

## Pika e nisjes

- Faqja dhe skenari fiktiv: lista e udhëtimeve `/` (faqja hyrëse), e hapur nga udhëtari fiktiv `300` me sesion lokal testimi. Të dhënat ishin të njëjta në të gjashtë matjet: udhëtimet fiktive 1 (Prishtinë → AAB), 2 (Fushë Kosovë → AAB) dhe 3 (Lipjan → AAB) në PostgreSQL 16 lokal; kontrollova që gjurma MD5 e tabelës `udhetimet` ishte e njëjtë para dhe pas (`3ad0197d…`).
- Pajisja ose emulimi, gjerësia, shfletuesi dhe versioni: Lighthouse 13.9.0 nga CLI, profili Mobile i paracaktuar (emulim ekrani 412 px, form factor mobile), Google Chrome for Testing 158.0.8127.88 headless në Linux.
- Mënyra e nisjes, profili i rrjetit dhe gjendja e cache-it: versioni për publikim me `npm run build` dhe `next start` në `http://localhost:3002`, i rindërtuar nga e para (`rm -rf .next`) për secilin variant. Auditimi: Navigation · Mobile · Performance, throttling i simuluar (RTT 150 ms, 1,6 Mbps, CPU 4×). Lighthouse pastroi ruajtjen e shfletuesit para çdo matjeje (cilësimi i paracaktuar, i njëjtë për të gjashtat); sesioni testues u dërgua si cookie në çdo kërkesë.
- Problemi që pashë dhe çfarë parashikova: për përdoruesin e kyçur, zilja “Njoftimet” shfaqet vetëm pasi klienti lexon `/api/njoftimet`. Rreshti i saj 44 px futet sipër përmbajtjes dhe e shtyn `<main>` poshtë. Lighthouse e tregoi zhvendosjen te elementi `body > main` me CLS 0,0431. Parashikova që rezervimi i hapësirës së ziles që në vizatimin e parë e çon CLS në 0, pa ndryshuar LCP. Për vizitorin anonim CLS ishte tashmë 0, prandaj nuk zgjodha atë rast.

## Matjet

Përdor të njëjtën metrikë me të njëjtën njësi dhe kushtet e mësipërme.

| Versioni | Commit | Metrika / njësia | Matja 1 | Matja 2 | Matja 3 | Mediana |
| --- | --- | --- | --- | --- | --- | --- |
| Para | `58e470c` | CLS (pa njësi) | 0,0431 | 0,0431 | 0,0431 | 0,0431 |
| Pas | `d8cfdc2` | CLS (pa njësi) | 0 | 0 | 0 | 0 |

Ndryshimi i medianës: 0,0431 → 0, pra −0,0431 (−100 %). Performanca u përmirësua për këtë metrikë. Matjet u kryen më 17.12.2026, 16:31–16:36 UTC.

Për informacion, LCP i matur në të njëjtat raporte: para 673, 647, 928 ms (mediana 673 ms); pas 654, 771, 651 ms (mediana 654 ms). Ndryshimi prej 19 ms është brenda luhatjes ndërmjet matjeve; nuk e paraqes si përmirësim të LCP.

## Ndryshimi

- Çfarë ndryshova dhe në cilin skedar: `aplikacioni/src/components/Njoftimet.tsx` dhe `Njoftimet.module.css`. Zilja tani vendoset brenda një rreshti `.slot { min-height: 44px; }` që vizatohet që në HTML-në e parë; zilja shfaqet brenda tij kur vjen përgjigjja. Logjika e njoftimeve, sesioni, polling-u dhe privatësia nuk ndryshuan. Commit: `d8cfdc2`.
- Çfarë tregojnë matjet dhe çfarë mund të ketë ndikuar në to: para ndryshimit e njëjta zhvendosje (0,0431 te `body > main`) u shfaq në të tri matjet; pas ndryshimit Lighthouse nuk gjeti asnjë zhvendosje në të tria. Rezultati është i qëndrueshëm sepse CLS varet nga rendi i vizatimit, jo nga shpejtësia. Kosto: vizitori anonim sheh një rresht bosh 44 px në krye; për të CLS mbeti 0. Gjatë punës gjeta një gabim timin në matje: serveri i vjetër kishte mbetur aktiv pas build-it të ri dhe kthente 500 për skedarët JS, gjë që do ta fshihte zilen dhe do të jepte CLS 0 të rremë. I hodha poshtë ato matje dhe i përsërita të gjashtat me build të pastër për secilin commit; tani raporti kontrollon edhe që asnjë kërkesë rrjeti nuk kthen 4xx/5xx.
- Lidhja e provës ose e pamjes pa të dhëna personale: [raporti Lighthouse para](docs/prova/java-13/lighthouse-para-1.html), [raporti Lighthouse pas](docs/prova/java-13/lighthouse-pas-1.html), [pamja përfundimtare para](docs/prova/java-13/pamja-para.jpg), [pamja përfundimtare pas](docs/prova/java-13/pamja-pas.jpg) dhe të gjashtë raportet JSON të ngjeshura në `docs/prova/java-13/`. Cookie e sesionit u hoq nga raportet para ruajtjes.

## Rasti 1 · Lista mbërrin më shpejt

- Filtri që provova dhe detajet që u hapën: aplikacioni nuk ka filtër qyteti. Në testin automatik `tests/week13.spec.ts` udhëtari hapi listën, gjeti kartën “Gjilan – AAB” të udhëtimit fiktiv `w13-gjilan` (1 vend) dhe hapi “Shiko detajet”; adresa u bë `/udhetimi/w13-gjilan`. LCP i listës mbeti afërsisht i njëjtë (mediana 673 → 654 ms).

- Përditësim, 24.12.2026: pas matjeve u shtua filtri “Qyteti i nisjes” te lista. `tests/week13.spec.ts` zgjedh “Gjilan”, gjen vetëm udhëtimin `w13-gjilan` dhe vazhdon me detajet, kërkesën dhe pranimin. Kaloi në 375 dhe 390 px. Gjashtë matjet më sipër u përkasin commit-eve të shënuara dhe nuk u përsëritën me filtrin.

## Rasti 2 · Pamja mbetet e qëndrueshme

- Pamja në telefon dhe çfarë ndodhi me butonin gjatë ngarkimit: në emulimin Mobile të Lighthouse, para ndryshimit zilja shtynte titullin, lidhjen “Hyr / Paneli im” dhe kartat 44 px poshtë pas ngarkimit. Pas ndryshimit pozicioni mbetet i njëjtë; testi `week13.spec.ts` kontrollon gjithashtu në 375 dhe 390 px që pozicioni i `<main>` mbetet i njëjtë pasi zilja bëhet e dukshme (prova kryesore e zhvendosjes mbetet matja e Lighthouse). Prova në telefon fizik nuk është bërë ende.

## Rasti 3 · Optimizimi ruan saktësinë

- Kërkesa fiktive dhe numri i vendeve para/pas pranimit: me commit-in `d8cfdc2`, udhëtari fiktiv `1320` dërgoi kërkesë për `w13-gjilan` (1 vend); shoferja pronare fiktive `1310` e pranoi nga `/shofer`. Pa Refresh, të dy sesionet treguan “U pranua” dhe 0 vende të lira. Lista tregoi më pas “Vende të lira: 0”.
- Çfarë ndodhi kur riprovova veprimin dhe kur hapa një llogari tjetër: pranimi i përsëritur ktheu `perfunduar` dhe vendet mbetën 0. Udhëtari tjetër `1330` nuk e mori kërkesën në `/api/gjendja` dhe mori histori njoftimesh bosh. Udhëtari `1320` kishte saktësisht 1 njoftim për kërkesën. Testi kaloi në 375 dhe 390 px (2/2). Regresioni i plotë i shfletuesit raportohet te `java-14.md`.
- Çfarë dështoi ose mbeti pa provuar: matjet u bënë në kompjuter me throttling të simuluar, jo në telefon real dhe jo në Vercel. Provat me dy telefona dhe me kolegun mbeten për studentin. Sesionet e testit janë të nënshkruara lokalisht, jo hyrje reale OAuth.

## Dorëzimi

- Lidhja e Issue-t, pasi ta hapësh: ende nuk është hapur. Formulari: https://github.com/arbenl/arbenl-mobile-assignments-2026-2027/issues/new?template=mobile-submission.yml&week=Java%2013
- Çfarë korrigjova, nëse kërkoi korrigjim kontrolli: do të plotësohet pas komentit të kontrollit automatik.

Ndihma nga AI: AI (Claude) gjeti zhvendosjen në raportet Lighthouse, propozoi dhe zbatoi rezervimin e hapësirës, ekzekutoi gjashtë matjet dhe testin e regresionit dhe hartoi këtë raport. Vlerat janë nga ekzekutime reale; studenti duhet ta përsërisë së paku një matje vetë në Chrome DevTools.
