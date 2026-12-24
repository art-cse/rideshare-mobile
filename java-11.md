# RideShare — Java 11: Njoftimet dhe angazhimi

## Çfarë shtova ndaj javës 10

Kur shoferi pranon një kërkesë, PostgreSQL ruan një njoftim personal për udhëtarin në të njëjtin transaksion me pranimin dhe zbritjen e vendeve. Ripërdora sesionet, funksionin e pranimit dhe ciklin e leximit afërsisht çdo pesë sekonda të Javës 10. Zilja tregon numrin e palexuar. Historia ruan edhe njoftimet e lexuara dhe çdo rresht hap kërkesën përkatëse. Toast-i del një herë për një ID të re gjatë sesionit të hapur. Hapja fillestare ngarkon historinë pa shfaqur toast për rreshtat ekzistues.

## Përgatitja

Provat automatike përdorën shfletuesin Edge dhe PostgreSQL 17 lokal me udhëtime fiktive `w11-a` dhe `w11-b`, secili me dy vende. Kërkesat ishin K-1 dhe K-2. Shoferi pronar dhe udhëtari punuan në kontekste të ndara të Playwright me sesione testimi të nënshkruara lokalisht. Databaza u rivendos ndërmjet skenarëve, prandaj ID-ja N-1 i referohet një rreshti të ndryshëm në provën e tretë.

### Prova 1: Rasti 1 · Përgjigjja bëhet njoftim

- **Hapat dhe përgjigjja e shoferit.** Shoferi pranoi K-1 për `w11-a` nga paneli. Kërkesa u pranua dhe mbeti një vend.
- **Rezultati i pritur te udhëtari.** Zilja kalon nga 0 në 1 dhe shfaqet një toast pa rifreskim manual.
- **Vëzhgimi dhe ID-ja.** Playwright verifikoi kalimin 0 → 1 dhe toast-in. SQL gjeti një rekord të palexuar N-1 për K-1. Zilja e shoferit mbeti në 0.
- **Hapja dhe rifreskimi.** N-1 hapi K-1. Pas konfirmimit të leximit dhe rifreskimit të historisë, N-1 mbeti i lexuar.

### Prova 2: Rasti 2 · Hapja dhe shënimi si i lexuar

- **Njoftimi dhe kërkesa.** N-1 hapi detajet e K-1 me statusin e pranuar dhe një vend të lirë.
- **Numri para dhe pas konfirmimit.** Testi vonoi përkohësisht PATCH-in. Gjatë pritjes numri qëndroi në 1. Pas përgjigjes së suksesshme kaloi në 0.
- **Historia.** Pas kthimit dhe rifreskimit rreshti N-1 mbeti në histori si i lexuar. Ripërsëritja e PATCH-it ruajti të njëjtën kohë leximi në testin e shërbimit.
- **Dështimi dhe riprovimi.** Në skenarin me dy njoftime, një kufizim i përkohshëm në PostgreSQL lokal refuzoi ndryshimin e `read_at` për njoftimin e K-1. Detajet u hapën, numri mbeti 2 dhe u shfaq butoni i riprovimit. Pas heqjes së kufizimit, riprovimi e uli numrin në 1.

### Prova 3: Rasti 3 · Rilidhja pa njoftime të dyfishta

- **Kërkesa dhe hapat.** K-2 i përkiste `w11-b`. Vetëm konteksti i udhëtarit kaloi offline. Shoferi mbeti online dhe e pranoi K-2.
- **Rezultati i pritur.** Gjatë ndërprerjes zilja mban 0 dhe historia shfaq paralajmërimin. Pas rilidhjes vjen njoftimi dhe dy lexime të tjera ruajnë të njëjtën gjendje.
- **Vëzhgimi.** Pas rilidhjes zilja tregoi 1 dhe u shfaq një toast. Pas mbylljes së tij, dy GET të suksesshme mbajtën numrin 1 dhe toast-i nuk u kthye. SQL gjeti vetëm N-1 për K-2. Rifreskimi riktheu historinë me të njëjtin rresht.

## Riverifikimi i 17.12.2026

Provat u përsëritën me Google Chrome dhe PostgreSQL 16.15 lokal, pa prekur Neon production. `tests/week11.spec.ts` kaloi në të tri profilet (375, 390, 1280 px) në tri përsëritje radhazi, bashkë me Javën 10: 51/51. `tests/week11.test.ts` kaloi me PGlite dhe me PostgreSQL real. Testi i ri i Javës 12 (`tests/week12.test.ts`) konfirmoi gjithashtu me lidhje të pavarura PostgreSQL që dy pranime njëkohësisht të së njëjtës kërkesë krijojnë vetëm 1 njoftim, gara për vendin e fundit krijon vetëm 1 njoftim për fituesin dhe dështimi i shkrimit të njoftimit kthen mbrapsht edhe pranimin edhe vendet.

Kërkesat e verifikuara: pranimi krijon njoftim për udhëtarin e saktë (zilja e shoferit mbetet 0); njoftimi dhe pranimi janë në një transaksion; numri i palexuar përditësohet vetë dhe ulet vetëm pas përgjigjes së suksesshme të `PATCH`; dështimi i shënimit tregon riprovimin; rilidhja dhe leximet e përsëritura nuk krijojnë toast ose rekord të dyfishtë; pranimi i përsëritur nuk krijon njoftim tjetër; historia mbetet pas Refresh; një sesion tjetër merr histori bosh dhe 404 për detajet dhe shënimin. Në testet që simulojnë gabime serveri me `page.route()`, service worker-i tani bllokohet që simulimi të jetë i përsëritshëm (commit `9bb18e8`).

**24.12.2026:** provat e Javës 11 kaluan përsëri në 375, 390 dhe 1280 px me Microsoft Edge dhe PostgreSQL 17 të izoluar.

## Prova me një hyrje tjetër

Prova personale me kolegun mbetet për t’u kryer. Kolegu mund të zgjedhë një kërkesë të re fiktive në një udhëtim me dy vende dhe të përdorë një sesion tjetër në shfletues. Para veprimit, parashikimi është një njoftim i palexuar vetëm për udhëtarin e asaj kërkese. Pas provës mund të krahasohen ID-ja në histori me kërkesën e hapur dhe të shpjegohet trigger-i në migrimin 004. Testet automatike provuan gjithashtu pranime paralele për K-1 dhe K-2 dhe një përsëritje për K-1. Dy pranime krijuan dy rekorde dhe përsëritja nuk shtoi rekord.

## Ku gjendet kodi dhe çfarë mbetet

- `aplikacioni/migrations/004-notifications.sql` shton tabelën `njoftimet`, indeksin e marrësit, kufizimin unik për kërkesën dhe llojin dhe trigger-in e pranimit. Një dështim i detyruar i shkrimit të njoftimit në testin PGlite riktheu edhe statusin në pritje dhe dy vendet. Migrimi krijon njoftime për pranimet që ndodhin pas instalimit.
- `aplikacioni/src/lib/njoftimet.ts` kontrollon sesionin dhe bashkon marrësin e njoftimit me udhëtarin e kërkesës në çdo lexim dhe modifikim. `GET /api/njoftimet` kthen historinë private. `PATCH /api/njoftimet` ruan kohën e leximit vetëm për marrësin. Përgjigjet përdorin `private, no-store`. Një sesion tjetër mori histori të zbrazët dhe 404 për detajet dhe modifikimin.
- `aplikacioni/src/components/Njoftimet.tsx` përdor `polling.ts` për ziljen, historinë dhe toast-in. `DetajNjoftimi.tsx` dhe `src/app/njoftimet/[id]/page.tsx` hapin kërkesën e lidhur dhe trajtojnë konfirmimin dhe riprovimin.
- `aplikacioni/tests/week11.test.ts` dhe `tests/week11.spec.ts` mbulojnë rregullat e databazës, API-në, rrjedhën me dy sesione dhe rilidhjen. Kaluan katër teste të reja me PGlite dhe nëntë prova Playwright me PostgreSQL 17 lokal në 375, 390 dhe 1280 px. Provat përdorën të dhëna fiktive. Demonstrimi në telefona fizikë mbetet për studentin.
- Toast-et kërkojnë që aplikacioni të jetë i hapur. Skedat në sfond mund të vonojnë ciklin e leximit. Gjendja e fundit qëndron në memorien e faqes gjatë ndërprerjes dhe historia ruhet në databazë. Demonstrimi gjendet në [RideShare](https://rideshare-mobile-five.vercel.app/panel).

## Zgjerime opsionale

Rrjedha e Javës 11 përdor njoftime brenda aplikacionit për pranimin. Refuzimi vazhdon si veprim i rezervimit. Web Push dhe njoftimet e sistemit mbeten zgjerime të mundshme.

## Ndihma nga AI (Artificial Intelligence — inteligjencë artificiale)

AI ndihmoi me analizën e ushtrimit, arkitekturën, zbatimin e migrimit dhe ndërfaqes, debugimin e kohës së navigimit në Playwright dhe ekzekutimin e testeve. Vëzhgimet e raportuara vijnë nga testet automatike. Prova personale dhe demonstrimi me kolegun mbeten për t’u plotësuar nga studenti.

## Pas dorëzimit të parë — përditëso më vonë

Dorëzimi bëhet nga studenti. Pas përgjigjes së kontrolluesit, këtu shtohen lidhja e Issue-t, commit-i i kontrolluar dhe rezultati i verifikimit.
