# RideShare — Java 12 · Validimi dhe siguria mobile

## Çfarë ndërtova
Nuk ndërtova rrugë të re pranimi. Forcova dhe provova rrugën ekzistuese të Javës 10: butoni “Prano kërkesën” → Server Action `pranoKerkesen` (`aplikacioni/src/app/kerkesat/actions.ts`) → `veproKerkesen("accept", id)` (`aplikacioni/src/lib/kerkesat.ts`) → funksioni PostgreSQL `rideshare_request_action` (`aplikacioni/migrations/003-accounts-trips-favorites.sql`). Në auditim nuk gjeta defekt sigurie në këtë rrugë, prandaj nuk e ndryshova kodin e prodhimit. Shtova provën e dedikuar `aplikacioni/tests/week12.test.ts`, që ekzekutohet vetëm kundër një PostgreSQL real dhe të izoluar, dhe bëra që skedarët e testeve të ekzekutohen njëri pas tjetrit kur përdorin këtë databazë të përbashkët (`vitest.config.ts`). Commit-i: `6f72df7`.

Fshehja e butonit nuk mjafton, sepse Server Action është një endpoint POST që mund të thirret nga kushdo që njeh formën e kërkesës, edhe me ID ose fusha të ndryshuara në DevTools. Prandaj çdo kontroll bëhet në server:

- **Autentikimi** (kush je): `profiliIm()` në `src/lib/lejet.ts` lexon identitetin vetëm nga sesioni JWT i NextAuth dhe profilin nga databaza. Pa sesion të vlefshëm rezultati është `hyr`.
- **Autorizimi** (çfarë të lejohet): roli lexohet nga tabela `profilet`, jo nga klienti. Pranimi kërkon rolin `shofer`; pastaj funksioni SQL krahason `udhetimet.shofer_id` me aktorin e sesionit. Një udhëtar ose shofer tjetër merr `ndaluar`.
- **Validimi**: ID-ja e kërkesës duhet të jetë tekst me format `^[1-9]\d{0,18}$` dhe brenda kufirit të `bigint`; përndryshe `fushe` para çdo shkrimi. Kërkesa që nuk ekziston kthen `ndaluar`, pa zbuluar nëse ID-ja ekziston.
- **Fusha të manipuluara**: Server Action lexon vetëm `id`. Roli, pronari dhe numri i vendeve nuk pranohen nga telefoni; vendet që zbriten vijnë nga rreshti i kërkesës në databazë.
- **SQL i parametrizuar**: të gjitha thirrjet përdorin tagged template të `@neondatabase/serverless`, ku vlerat shkojnë si parametra.
- **Atomiciteti dhe gara**: funksioni bllokon rreshtin e udhëtimit me `SELECT … FOR UPDATE`, pastaj rreshtin e kërkesës, kontrollon `statusi = 'pending'` dhe `vende >= req.vende`, dhe vetëm atëherë ul vendet dhe ndryshon statusin në të njëjtën deklaratë/transaksion. Thirrja e dytë pret bllokimin dhe lexon vlerën e re.
- **Idempotenca**: pranimi i përsëritur gjen statusin `accepted` dhe kthen `perfunduar` pa zbritur vende.
- **Kufizimet e databazës**: `udhetimet.vende CHECK (vende >= 0)`, `kerkesat.vende BETWEEN 1 AND 8`, indeksi unik për një kërkesë aktive për udhëtar/udhëtim dhe `njoftimet UNIQUE (kerkesa_id, lloji)`.
- **Gabimet**: çdo përjashtim nga databaza kthehet si `databaza` (“Nuk u lidhëm me databazën. Provo përsëri.”), jo si sukses. Transaksioni kthehet mbrapsht i tëri.

Server Actions nuk kthejnë kode HTTP. Kodet e aplikacionit përkojnë kështu: `hyr` ≈ 401, `ndaluar` ≈ 403, `fushe` ≈ 400 (validim), `pa_vende` ≈ 409 (konflikt), `perfunduar` = përsëritje pa ndryshim, `pranuar` = sukses pas ruajtjes.

## Përgatitja
Provat u ekzekutuan më 17.12.2026 me Vitest 5.0.5 dhe PostgreSQL 16.15 lokal (`127.0.0.1:55432/rideshare_test`), të izoluar nga Neon production. Nuk u përdor `DATABASE_URL` dhe nuk u ndryshua asnjë e dhënë në production.

- Udhëtimet fiktive: `w12-dy` me 2 vende (pronar shoferi `1201`), `w12-nje` me 1 vend (pronar `1201`) dhe `w12-tjeter` me 3 vende (pronar shoferi tjetër `1202`).
- Udhëtarët fiktivë: `1301` (Udhëtarja A) dhe `1302` (Udhëtari B).
- Sesionet: secili hap i testit simulon sesionin e një përdoruesi të vetëm (mock i `getServerSession`), ndërsa SQL-ja, funksionet dhe kufizimet janë reale. Për garat, çdo thirrje merr lidhjen e vet nga `pg.Pool`, pra dy lidhje të pavarura PostgreSQL.
- Komanda: `RIDESHARE_LOCAL_POSTGRES=1 npx vitest run tests/week12.test.ts`. Me `RIDESHARE_EVIDENCE=1` testi shkruan rezultatet reale te [`docs/prova/java-12-rezultatet.json`](docs/prova/java-12-rezultatet.json), pa kredenciale ose cookies.

## Provat që bëra
Këto janë rezultate të testeve automatike të integrimit, jo demonstrim personal në telefon. Testi kaloi 8/8 dhe pastaj edhe pesë ekzekutime të njëpasnjëshme 8/8.

### Rasti 1 · Pranimi i vlefshëm
- ID e udhëtimit dhe kërkesës, vendet para/pas: udhëtimi `w12-dy`, kërkesa K-1 nga udhëtarja `1301` për 1 vend. Vendet para pranimit: 2; pas pranimit: 1.
- Veprimi, përgjigjja reale dhe gjendja e ruajtur: shoferi pronar `1201` thirri `veproKerkesen("accept","1")`; përgjigjja ishte `pranuar`. Në databazë `statusi = 'accepted'`, `vende = 1` dhe u krijua saktësisht 1 njoftim për K-1.
- Çfarë pa udhëtari pas rileximit: `lexoKerkesat()` me sesionin e udhëtares dhe me sesionin e shoferit ktheu të njëjtën gjendje: `accepted`, 1 vend i lirë.
- Përsëritja me të njëjtën ID dhe numri i vendeve: thirrja e dytë ktheu `perfunduar`; vendet mbetën 1 dhe numri i njoftimeve mbeti 1.
- Prova shtesë me Server Action reale: `pranoKerkesen(FormData)` u thirr me `id=1` dhe fushat e falsifikuara `roli=shofer`, `shofer_id=1301`, `vende=0`, `vende_lira=99`. Si udhëtare u ridrejtua te `/shofer?m=ndaluar` dhe databaza mbeti `pending`/2 vende. Si pronar u ridrejtua te `/shofer?m=pranuar` dhe vendet u bënë 1; fushat shtesë u injoruan.

### Rasti 2 · Serveri refuzon veprimin e palejuar
- Si e thirre veprimin nga sesioni i udhëtarit në projektin tënd: funksioni i serverit `veproKerkesen("accept", id)` u thirr drejtpërdrejt, pa ndërfaqe, me sesionin e udhëtares `1301`. Butoni nuk ishte pjesë e provës.
- Kodi/mesazhi real, statusi dhe vendet e pandryshuara: udhëtarja `1301` → `ndaluar` (“Nuk ke leje për këtë kërkesë.”); udhëtari tjetër `1302` → `ndaluar`; shoferi `1202`, që nuk e zotëron `w12-dy` → `ndaluar`. Pas çdo përpjekjeje krahasova një fotografi të plotë të `kerkesat`, `udhetimet w12-*` dhe numrit të `njoftimet`: identike me gjendjen fillestare (K-1 `pending`, 2 vende, 0 njoftime). Edhe thirrja e drejtpërdrejtë SQL `rideshare_request_action('1202','accept',…)` ktheu `ndaluar`.
- Prova pa sesion dhe me ID të pavlefshme; çfarë ndryshove: pa sesion → `hyr`. ID `abc`, `0`, `-1`, `1 OR 1=1`, bosh, `9223372036854775808` dhe numri 42 (jo tekst) → `fushe`, pa asnjë query shkrimi. ID `999999` që nuk ekziston → `ndaluar`. Databaza nuk ndryshoi në asnjë rast. Nuk ndryshova kod, sepse kontrollet ekzistonin; shtova provën që i dëshmon.

### Rasti 3 · Vendi i fundit, vetëm një fitues
- Udhëtim i ri me 1 vend dhe dy ID kërkesash në pritje: `w12-nje` me 1 vend; K-1 nga `1301` dhe K-2 nga `1302`, të dyja `pending`.
- Si nise dy thirrje pa pritur përfundimin e së parës dhe ku verifikove mbivendosjen: një lidhje e tretë mbajti përkohësisht `SELECT … FOR UPDATE` mbi `w12-nje`. Të dy pranimet u nisën me `Promise.all` pa pritur njëri-tjetrin. Testi priti derisa `pg_stat_activity` tregoi **2** thirrje `rideshare_request_action` njëkohësisht në pritje për bllokim (`wait_event_type = 'Lock'`), pastaj e liroi bllokimin. Kjo dëshmon që thirrjet u mbivendosën; nuk janë dy klikime të njëpasnjëshme.
- Dy përgjigjet reale, kërkesat e pranuara dhe vendet e ruajtura: rendi K-1 → K-2: K-2 `pranuar`, K-1 `pa_vende`. Rendi i kundërt K-2 → K-1: K-1 `pranuar`, K-2 `pa_vende`. Në të dy raundet: saktësisht 1 kërkesë `accepted`, 1 `pending`, `vende = 0` dhe vetëm 1 njoftim (për fituesin).
- Çfarë panë të dy udhëtarët pas rileximit; prova me rend të kundërt: secili udhëtar me sesionin e vet pa 0 vende; fituesi pa `accepted`, tjetri `pending`. Fituesi ndryshoi sipas radhës së marrjes së bllokimit, por numri i pranimeve mbeti gjithmonë 1.
- Prova shtesë: dy pranime njëkohësisht të së njëjtës K-1 dhanë `pranuar` + `perfunduar`, vendet ranë vetëm një herë (2 → 1) dhe u krijua 1 njoftim. Pranimi i shoferit në garë me anulimin e udhëtares (të dyja radhët, të mbivendosura) përfundoi në një gjendje të vetme të qëndrueshme: në këto ekzekutime anulimi fitoi (`anuluar` + `perfunduar`), statusi `cancelled`, 1 vend i mbetur dhe 0 njoftime. Testi pranon secilin fitues, por kërkon që vendet dhe njoftimet të përputhen me statusin final.
- Kufizimet: një kërkesë për 2 vende në `w12-dy` u pranua dhe vendet ranë 2 → 0; kërkesa tjetër për 1 vend mori `pa_vende` dhe mbeti `pending`. `UPDATE udhetimet SET vende=-1` u refuzua nga `CHECK ((vende >= 0))`. Kur një trigger prove dështoi gjatë futjes së njoftimit, përgjigjja ishte `databaza` dhe u kthyen mbrapsht statusi (`pending`), vendet (2) dhe njoftimi (0); riprovimi pas heqjes së trigger-it ktheu `pranuar`.

## Ku gjendet puna
- Server Action: `aplikacioni/src/app/kerkesat/actions.ts` (`pranoKerkesen`).
- Leximi i sesionit, roli dhe validimi: `aplikacioni/src/lib/lejet.ts` (`profiliIm`), `aplikacioni/src/lib/identity.ts`, `aplikacioni/src/lib/kerkesat.ts` (`veproKerkesen`).
- Kontrolli i pronarit, bllokimi dhe ndryshimi atomik: `rideshare_request_action` në `aplikacioni/migrations/003-accounts-trips-favorites.sql`. Statusi dhe vendet lidhen kështu: bllokohet udhëtimi → kontrollohet pronari → bllokohet kërkesa → kontrollohet `pending` dhe kapaciteti → `UPDATE udhetimet SET vende = vende - req.vende` dhe `UPDATE kerkesat SET statusi='accepted'` në të njëjtin transaksion; trigger-i i `004-notifications.sql` shton njoftimin në të njëjtin transaksion.
- Kufizimet: `aplikacioni/schema.sql`, `migrations/001-seat-requests.sql`, `migrations/004-notifications.sql`.
- Testet: `aplikacioni/tests/week12.test.ts` (8 teste me PostgreSQL real) dhe testet ekzistuese `aplikacioni/tests/kerkesat.test.ts`.
- Rezultatet e ruajtura: `docs/prova/java-12-rezultatet.json`.
- Aplikacioni i publikuar: https://rideshare-mobile-five.vercel.app

## Forcimi pas raportit të parë, 24.12.2026
Pjesët më sipër përshkruajnë funksionin e migrimit 003. Migrimi `aplikacioni/migrations/006-request-acceptance.sql` e zëvendëson atë funksion. Tani çdo `UPDATE` duhet të kthejë saktësisht një rresht (`INTO STRICT`). Nëse vendet ose statusi nuk shkruhen, i gjithë pranimi kthehet mbrapsht dhe përgjigjja është `databaza`. Dy teste te `tests/kerkesat.test.ts` e provojnë këtë për secilën tabelë.

`aplikacioni/tests/week12.spec.ts` shton prova me formularët realë dhe hyrje reale me përdorues e fjalëkalim, me katër llogari fiktive në databazën lokale: pranimi dhe përsëritja, refuzimi i udhëtarit, i shoferit tjetër dhe i vizitorit, ID të pavlefshme, dështimi i shkrimit dhe dy pranime të mbivendosura në të dy radhët. Të trija kaluan në 375 dhe 390 px. `tests/week12.test.ts` kaloi 8/8 edhe me funksionin e ri.

Migrimi 006 u aplikua në Neon production më 24.12.2026, pas kopjes rezervë dhe provës në PostgreSQL 18 të izoluar. Të gjithë rreshtat mbetën të pandryshuar ([raporti](docs/migrimi-006.md)).

## Prova me kolegun
Nuk është kryer ende dhe nuk e paraqes si të kryer. Propozim për klasë: kolegu zgjedh një udhëtim të ri fiktiv me 1 vend dhe dy kërkesa, dhe vendos rendin e nisjes. Parashikimi im: vetëm një pranim, vendet 0, kërkesa tjetër `pa_vende`/në pritje. Funksioni që e shpjegon është `rideshare_request_action` (bllokimi `FOR UPDATE` i udhëtimit). Rezultati real duhet shtuar këtu pas provës.

## Kufizimi dhe përmirësimi
- Sesionet në test janë të simuluara; SQL, kufizimet dhe garat janë reale. Hyrja reale me dy llogari dhe dy telefona mbetet demonstrim personal i studentit.
- Provat u bënë në PostgreSQL 16 lokal, jo në Neon production. Neon përdor të njëjtin funksion SQL, por nuk u ekzekutua aty asnjë provë shkatërruese.
- Server Actions kthejnë kode aplikacioni dhe ridrejtim, jo HTTP 403/409.
- Kërkesa që nuk ekziston dhe kërkesa e një shoferi tjetër japin të njëjtin mesazh (`ndaluar`); kjo është e qëllimshme, por mesazhi për përdoruesin mund të jetë më i qartë.
- Përmirësim i mundshëm: rate limiting për veprimet e pranimit dhe regjistrim audit i përpjekjeve të refuzuara.

## Ndihma nga AI (Artificial Intelligence – inteligjencë artificiale)
AI (Claude) ndihmoi me auditimin e kodit të pranimit, shkrimin e `tests/week12.test.ts`, ekzekutimin e tij në PostgreSQL lokal dhe hartimin e këtij raporti. Të gjitha vlerat më lart vijnë nga ekzekutime reale të testit më 17.12.2026. Studenti duhet ta lexojë testin, ta ekzekutojë vetë dhe ta shpjegojë bllokimin `FOR UPDATE` në klasë.

## Pas dorëzimit të parë
Ky seksion mund të mbetet kështu fillimisht. Pas dorëzimit nga studenti shtohen linku i Issue-t, commit-i i kontrolluar dhe çfarë u përmirësua. Përgjigjja 2/2 kontrollon strukturën e raportit dhe package.json; nuk teston automatikisht sigurinë, databazën apo garën mes shkrimeve dhe nuk është notë.
