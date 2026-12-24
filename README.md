# RideShare AAB

RideShare lidh udhëtarët me shoferë që ofrojnë vende për në AAB. Zgjidh një udhëtim në listë dhe shtyp **Kërko vend**. Pas hyrjes, hapet formulari i të njëjtit udhëtim. Kërkesa ruhet në pritje. Vetëm pranimi nga shoferi pronar zbret vendet dhe krijon njoftimin personal të udhëtarit. [Hap aplikacionin](https://rideshare-mobile-five.vercel.app).

## Rrjedhat kryesore

| Rruga | Sjellja |
| --- | --- |
| `/`, `/udhetimi/[id]` | Lista dhe detajet publike lexohen nga Neon. Lista filtrohet sipas qytetit të nisjes. Detajet ofrojnë kërkesën për vend dhe preferimin personal me yll. |
| `/panel` | Hyrje me llogari lokale ose GitHub. Roli përcaktohet nga profili në server. |
| `/udhetimi/[id]/kerko`, `/kerkesat` | Udhëtari dërgon kërkesën dhe sheh statusin. Mund të përfshijë vendtakimin dhe lidhjen e hartës. Rruga e mëparshme `/udhetimi/[id]/kerkesa` ridrejton këtu, te formulari i të njëjtit udhëtim. |
| `/shofer` | Shoferi menaxhon udhëtimet e veta dhe pranon ose refuzon kërkesat. Paneli dhe faqet e udhëtarit rilexojnë gjendjen afërsisht çdo pesë sekonda. |
| `/njoftimet` | Historia personale dhe gjendja e leximit ruhen në PostgreSQL. |
| `/java-08-test` | Faqja publike e kontrollit të kursit përdor udhëtimin fiktiv të Dritonit. Vendtakimi dhe pozicioni qëndrojnë në memorie. Faqja punon pa hyrje dhe pa databazë. |

PWA-ja ruan listën publike për lexim offline. Kërkesat dhe të dhënat personale kërkojnë lidhje. [Rrjedha e rezervimit](docs/kerkesat-reale.md) · [Llogaritë dhe pronësia](docs/llogarite-dhe-java09.md).

## Arkitektura

- **Next.js 16 (App Router), React 19, TypeScript.** Faqet lexojnë të dhënat në server. Veprimet kryhen me Server Actions dhe Route Handlers.
- **Neon PostgreSQL.** Pranimi, vendet dhe njoftimi ndryshojnë në një transaksion. Funksioni SQL bllokon udhëtimin, prandaj vendi i fundit jepet vetëm një herë.
- **NextAuth 4.** Sesion JWT dyorësh me GitHub ose llogari lokale. Roli dhe pronësia lexohen nga databaza në çdo veprim.
- **Sinkronizimi.** Lexim i ri rreth pesë sekonda pas përfundimit të të mëparshmit.
- **Service worker.** Ruan vetëm listën publike, ikonat dhe faqen offline.
- **Vitest, PGlite, PostgreSQL 17, Playwright, GitHub Actions, Vercel.**

## Nisja lokale

Nga rrënja e repository-t, me Node.js 22.12 ose më të ri (Vercel përdor 24.x):

```powershell
cd aplikacioni
npm.cmd ci
npm.cmd run dev -- --port 3000
```

Hap http://localhost:3000. Për funksionet që përdorin databazën ose sesionin, vendos konfigurimin privat në `aplikacioni/.env.local`:

| Variabla | Përdorimi |
| --- | --- |
| `DATABASE_URL` | Lidhja PostgreSQL e degës Neon të këtij mjedisi. |
| `NEXTAUTH_URL` | Origjina e aplikacionit, p.sh. `http://localhost:3000`. |
| `NEXTAUTH_SECRET` | Sekret i qëndrueshëm për sesionet e këtij mjedisi. |
| `GITHUB_ID`, `GITHUB_SECRET` | Kredencialet e GitHub OAuth App për hyrjen me GitHub. Callback-u është `/api/auth/callback/github` në të njëjtën origjinë. |

Në një databazë të re, apliko `aplikacioni/schema.sql`, `aplikacioni/schema-java05.sql` dhe më pas migrimet SQL te `aplikacioni/migrations/` në rend numerik. Në një databazë ekzistuese apliko vetëm migrimet që mungojnë. Në Neon production janë aplikuar migrimet 001–006; i fundit më 24.12.2026 ([raporti dhe kthimi](docs/migrimi-006.md)). Sekretet ruhen në konfigurimin lokal ose në Vercel. Projekti në Vercel ndërtohet nga `aplikacioni/` në degën `main`.

## Kontrollet automatike

Nga `aplikacioni/`:

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
```

Vetëm tri rastet e detyrueshme të Javës 14: `npm.cmd test -- tests/pranim.test.ts`. Çdo push ekzekuton të gjitha kontrollet në [GitHub Actions](https://github.com/art-cse/rideshare-mobile/actions).

Vitest përdor PGlite për testet e izoluara. Provat me dy lidhje njëkohësisht kërkojnë PostgreSQL. Playwright përdor Edge në 375 dhe 390 px, si dhe një pamje desktop për njoftimet. Me një server të nisur, prova e vendtakimit ekzekutohet me `npm.cmd run test:browser -- tests/week08.spec.ts`. Provat e rezervimeve përdorin databazën e dedikuar lokale të testeve. [Përgatitja e PostgreSQL për prova](docs/kerkesat-reale.md).

## Raportet e kursit

| Java | Puna |
| --- | --- |
| 1–2 | [Exit ticket](exit-ticket.md), [PRD](prd.md), [projekti RideShare](java-02.md) dhe [skica](skica.png). Projekti individual është Intermed. Tri intervistat mbeten për studentin. |
| 3–5 | [Lista dhe navigimi](java-03.md), [leximi nga Neon](java-04.md), [sesioni dhe pronësia](java-05.md). |
| 6–8 | [PWA dhe cache offline](java-06.md), [rasti i MVP-së dhe versionet para/pas](java-07.md), [vendtakimi dhe vendndodhja](java-08.md). Rruga e kontrollit të Javës 8 caktohet nga [mobile-week08.json](mobile-week08.json). |
| 9–11 | [Preferimet optimiste](java-09.md), [sinkronizimi i dy sesioneve](java-10.md), [njoftimet personale](java-11.md). |
| 12 | [Validimi i pranimit, transaksioni dhe gara për vendin e fundit](java-12.md). |
| 13 | [Matjet Lighthouse dhe regresioni i rezervimit](java-13.md). |
| 14 | [Tri rastet e pranimit, CI dhe publikimi](java-14.md). |
| 15 | [Demonstrimi përfundimtar](java-15.md). |

Raportet ruajnë vëzhgimet e versionit të provuar. Simulimi i rezervimit i dokumentuar në Javët 3–7 i përket historikut. Demonstrimet personale dhe intervistat shënohen vetëm kur studenti i ka kryer. [Materialet e kursit](https://arbenl.github.io/lendet/2026-2027/mobile/).

## Demonstrimi përfundimtar

Hap [aplikacionin](https://rideshare-mobile-five.vercel.app) në dy sesione: shoferi krijon një udhëtim fiktiv me një vend, udhëtari dërgon kërkesën, shoferi e pranon dhe të dy shohin “U pranua” dhe 0 vende. [Udhëzuesi i plotë dhe pyetjet e mbrojtjes](docs/udhezuesi-mbrojtjes.md).

## Kufizimet e njohura

- Një rezervim i pranuar nuk anulohet nga aplikacioni dhe vendi nuk kthehet automatikisht.
- Udhëtimi ka orë, por jo datë.
- Njoftimet shfaqen vetëm kur aplikacioni është i hapur; nuk ka Web Push.
- Offline lexohet vetëm lista publike.
- Vercel publikon nga `main` pa pritur përfundimin e CI-së.
- Provat në telefona fizikë mbeten për studentin.
