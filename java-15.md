# RideShare — Java 15

## Çfarë ndërtova
Kjo javë përmbledh projektin dhe përgatit demonstrimin. RideShare i ndihmon studentët të gjejnë një vend në makinë drejt AAB-së. Udhëtari zgjedh një udhëtim dhe kërkon vend. Shoferi pronar e pranon ose e refuzon. Vendet ulen vetëm pas pranimit dhe udhëtari merr njoftim.

[Udhëzuesi i demonstrimit dhe i mbrojtjes](docs/udhezuesi-mbrojtjes.md) përmban hapat, rastin e vështirë dhe pyetjet teknike.

## Provat që bëra
Rezultatet më poshtë vijnë nga testet automatike. Demonstrimi para klasës dhe prova me kolegun nuk janë kryer ende.

### Prova 1: Demoja ka një fillim, veprim dhe rezultat të qartë.
- Hapat: lista → filtri “Gjilan” → detajet → kërkesa e udhëtarit → pranimi nga shoferi → pamja e të dyve.
- Rezultati i pritur: kërkesa kalon nga “Në pritje” në “U pranua”, vendet nga 1 në 0 dhe udhëtari merr një njoftim.
- Çfarë ndodhi: `tests/week13.spec.ts` e kaloi këtë rrjedhë në 375 dhe 390 px, me dy sesione dhe pa rifreskim me dorë. Përsëritja e pranimit la 0 vende. Një udhëtar i tretë nuk e pa kërkesën.

### Prova 2: Mund të shpjegoj kontributin tim pa lexuar kodin e AI-së.
- Hapat: një koleg zgjedh një pyetje nga udhëzuesi dhe unë përgjigjem duke treguar aplikacionin.
- Rezultati i pritur: shpjegoj pse kontrolli bëhet në server dhe si mbrohet vendi i fundit.
- Çfarë ndodhi: **nuk është kryer ende.** Rezultati shënohet pas provës me kolegun.

### Prova 3: Raporti përmban linkun e demos dhe kufizimet e njohura.
- Hapat: hap linkun publik dhe krahaso kufizimet me sjelljen e aplikacionit.
- Rezultati i pritur: aplikacioni hapet pa llogari Vercel dhe kufizimet janë të shënuara më poshtë.
- Çfarë ndodhi: më 24.12.2026 [demoja publike](https://rideshare-mobile-five.vercel.app) u hap me HTTP 200 dhe lista u lexua nga Neon.

### Rasti i vështirë: dy kërkesa për vendin e fundit
Dy udhëtarë kërkojnë të njëjtin vend dhe shoferi i pranon të dyja pothuajse njëkohësisht. Testi me PostgreSQL verifikoi që të dy thirrjet po prisnin njëkohësisht. Njëra mori `pranuar`, tjetra `pa_vende`. Vendet mbetën 0, me një pranim dhe një njoftim. Kjo u provua në të dy radhët.

## Vendimi teknik
Pranimi kryhet nga një funksion në PostgreSQL. Funksioni bllokon rreshtin e udhëtimit, kontrollon pronarin, statusin dhe vendet, dhe i ndryshon të gjitha në një transaksion. Kontrolli vetëm në telefon ose me dy pyetje të ndara do të lejonte që dy pranime të lexonin të njëjtin vend të lirë.

Përditësimi i ekraneve bëhet me lexim afërsisht çdo pesë sekonda. Kjo zgjidhje është më e thjeshtë se WebSocket dhe funksionon në Vercel pa server të veçantë. Çmimi është një vonesë prej disa sekondash.

## Ku gjendet puna
- Demoja: https://rideshare-mobile-five.vercel.app
- Repository: https://github.com/art-cse/rideshare-mobile
- Pranimi: `aplikacioni/src/lib/kerkesat.ts` dhe `aplikacioni/migrations/006-request-acceptance.sql`
- Sesioni dhe roli: `aplikacioni/src/lib/lejet.ts`
- Sinkronizimi: `aplikacioni/src/lib/polling.ts`, `aplikacioni/src/components/useGjendja.ts`
- Njoftimet: `aplikacioni/src/lib/njoftimet.ts`
- Puna offline: `aplikacioni/public/sw.js`, `aplikacioni/public/offline.html`
- Testet dhe CI: [java-14.md](java-14.md)

## Çfarë mbetet për përmirësim
- Pas pranimit, udhëtari nuk mund ta anulojë rezervimin dhe vendi nuk kthehet automatikisht.
- Ora ruhet pa datë, prandaj aplikacioni nuk dallon ditët.
- Njoftimet shfaqen vetëm kur aplikacioni është i hapur. Hapi i ardhshëm është Web Push.
- Offline lexohet vetëm lista publike. Kërkesat duan lidhje me serverin.
- Prova në telefona fizikë dhe prova e plotë e hyrjes dhe daljes me GitHub mbeten për t’u dokumentuar.

## Ndihma nga AI (Artificial Intelligence – inteligjencë artificiale)
AI ndihmoi gjerësisht gjatë semestrit: me kodin, testet, gjetjen e gabimeve dhe hartimin e raporteve. Këtë javë AI (Claude) shkroi raportin dhe udhëzuesin e mbrojtjes dhe ekzekutoi testet. Verifikimi im personal mbetet demonstrimi në telefon dhe shpjegimi me gojë, që nuk janë kryer ende.
