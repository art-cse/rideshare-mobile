# RideShare — Java 14

## Çfarë ndërtova
Në Javën 13 testet ekzekutoheshin me dorë. Në Javën 14 çdo push kontrollohet nga GitHub Actions dhe tri rastet e pranimit kanë testin e vet.

- `aplikacioni/tests/pranim.test.ts` mbulon tri rastet e detyrueshme. Çdo test kontrollon përgjigjen e serverit dhe pastaj rilexon statusin dhe vendet nga databaza.
- `.github/workflows/ci.yml` instalon me `npm ci`, kontrollon ESLint dhe TypeScript, ekzekuton Vitest me PGlite dhe me PostgreSQL 17, ndërton aplikacionin dhe nis provat Playwright. Përdor vetëm të dhëna fiktive dhe asnjë sekret të prodhimit.
- Migrimi `006-request-acceptance.sql` e anulon pranimin e plotë nëse njëri nga dy ndryshimet (vendet ose statusi) nuk shkruhet.
- Lista mori filtrin “Qyteti i nisjes”, i kërkuar te rrjedha e provës së Javës 13.
- Faqja `/java-08-test` hapet përsëri pa databazë. Versioni `4a3c20a` kthente 404 në prodhim, prandaj testi automatik i Javës 8 nuk do të kalonte.

## Prova 1 — Testet dhe ndërtimi
Skedari i testit: `aplikacioni/tests/pranim.test.ts`. Komanda: `npm test -- tests/pranim.test.ts`, nga dosja `aplikacioni/`.

Server Actions kthejnë kode të aplikacionit dhe jo kode HTTP: `pranuar` = sukses, `pa_vende` ≈ 409, `ndaluar` ≈ 403.

| Rasti | Gjendja dhe veprimi | Pritshmëria | Rezultati real pas rileximit | Niveli i provës |
| --- | --- | --- | --- | --- |
| 1 · Pranimi i vlefshëm | U7 ka 1 vend; K2 e Artës në pritje. Dritoni, pronari i U7, pranon K2. | K2 e pranuar, 0 vende | `pranuar`; K2 `accepted`; 0 vende. Kaloi. | Funksioni i serverit + SQL reale; sesion i simuluar |
| 2 · Vendi i fundit është zënë | K1 dhe K2 në pritje për 1 vend. Dritoni pranon K1, pastaj provon K2. | Konflikt, K2 në pritje, 0 vende | `pa_vende`; K2 `pending`; K1 `accepted`; 0 vende. Kaloi. | Funksioni i serverit + SQL reale; sesion i simuluar |
| 3 · Shoferi tjetër nuk ka leje | Beni, pronar i U9, provon të pranojë K2 në U7. | Pa leje, K2 në pritje, 1 vend | `ndaluar`; K2 `pending`; U7 1 vend; U9 3 vende. Kaloi. | Funksioni i serverit + SQL reale; sesion i simuluar |

Të tria rastet kaluan me PGlite dhe me PostgreSQL 17 të izoluar.

### Gabimi i përkohshëm
Gabimi u vendos në një kopje të projektit jashtë repository-t. Kodi i repository-t nuk u prek dhe varianti me gabim nuk u ruajt në Git dhe nuk u publikua.

| Varianti | Ndryshimi | Testi që e kapi | Pritej → ndodhi |
| --- | --- | --- | --- |
| Pa gabim | asnjë | asnjë; 3/3 kaluan | — |
| Vendet nuk ulen | `vende = vende - req.vende` u bë `vende = vende` | Rasti 1 (dhe Rasti 2) | `0` → `1` |
| Pa kontroll vendesh | u hoq kontrolli `trip.vende < req.vende` | Rasti 2 | `pa_vende` → `databaza` |
| Pa kontroll pronari | u hoq kontrolli i `shofer_id` | Rasti 3 | `ndaluar` → `pranuar` |

Rreshti i parë i gabimeve është ushtrimi i kërkuar. Dy të tjerët tregojnë se edhe Rastet 2 dhe 3 e zbulojnë mungesën e mbrojtjes së tyre. Në variantin pa kontroll vendesh, kufizimi `CHECK (vende >= 0)` e ndaloi shkrimin edhe pa kodin. Ritestimi me funksionin e saktë dha 3/3.

### Kontrolli i plotë, 24.12.2026
Commit-i bazë është `4a3c20af4f2852c8751975063e75cf171532f953`, bashkë me ndryshimet e përshkruara te “Çfarë ndërtova”. Mjedisi: Windows 11, Node 24.15.0, Microsoft Edge, PostgreSQL 17 në Docker.

| Komanda | Rezultati |
| --- | --- |
| `npm ci` | 410 paketa, 0 dobësi të raportuara |
| `npm run lint` | kaloi |
| `npm run typecheck` | kaloi |
| `npm test` (PGlite) | 53 kaluan; 9 u kapërcyen sepse kërkojnë PostgreSQL real |
| `npm test` me `RIDESHARE_LOCAL_POSTGRES=1` | 62/62 kaluan |
| `npm run build` | kaloi |
| Playwright me PostgreSQL të izoluar | 73/73 kaluan |
| Playwright pa databazë (panelin publik dhe Javën 8) | 20/20 kaluan |

### Versioni dhe CI
CI për `4a3c20a` kaloi në çdo hap më 17.12.2026: [ekzekutimi 50104880278](https://github.com/art-cse/rideshare-mobile/actions/runs/50104880278). Deployment-i i prodhimit në Vercel, `dpl_4HCkj6drrd6pTCbQ6mEpnzJhM5CN`, ka të njëjtin commit dhe gjendjen READY. Versioni i testuar dhe ai i publikuar përputheshin.

Më 24.12.2026 CI dështoi për commit-in `2dc8da1` ([ekzekutimi 51612795131](https://github.com/art-cse/rideshare-mobile/actions/runs/51612795131)): 71 prova Playwright kaluan, 1 dështoi dhe 1 nuk u ekzekutua. Gjatë ngarkimit, React mban për pak çast një kopje të fshehur të panelit dhe testi e numëronte edhe atë. Në 8 përsëritje përdoruesi pa gjithmonë vetëm një kopje, prandaj u korrigjua testi dhe jo aplikacioni. Tani kontrollohen vetëm elementet e dukshme. Vercel e kishte publikuar ndërkohë këtë commit, sepse nuk e pret CI-në.

Ky raport ruhet në një commit të ri, prandaj SHA-ja e tij nuk mund të shkruhet brenda vetes. Pas push-it krahasohen SHA-ja e Actions dhe e Vercel dhe vlera shënohet në komentin e Issue-t të Javës 14. Publikimi në Vercel është automatik nga dega `main` dhe nuk e pret përfundimin e CI-së.

## Prova 2 — Demonstrimi publik
Adresa publike: https://rideshare-mobile-five.vercel.app. Commit-i i publikuar gjatë kontrollit më 24.12.2026: `4a3c20a`.

Kontroll automatik vetëm me lexim, Edge me pamje 375 dhe 390 px: lista, detajet, paneli dhe lista offline u hapën pa lëvizje anash dhe pa gabime skripti. ID-ja që mungon dha 404. API-të private `/api/gjendja` dhe `/api/njoftimet` dhanë 401 pa hyrje.

Kërkesa dhe pranimi me dy sesione u provuan automatikisht në mjedisin lokal (`tests/week13.spec.ts`): udhëtari kërkoi vendin e vetëm, shoferi e pranoi, të dy pamjet treguan “U pranua” dhe 0 vende. Përsëritja e pranimit nuk uli vende të tjera.

**Prova në telefon fizik me adresën publike nuk është kryer ende.** Pajisja, shfletuesi, ora dhe rezultati shënohen këtu pasi ta kryej personalisht sipas [udhëzuesit të demonstrimit](docs/udhezuesi-mbrojtjes.md).

## Prova 3 — Udhëzimet në README
[README.md](README.md) përshkruan instalimin me `npm ci`, nisjen me `npm run dev`, migrimet, testet dhe publikimin. Aplikacioni gjendet te `aplikacioni/`. Variablat: `DATABASE_URL`, `NEXTAUTH_URL`, `NEXTAUTH_SECRET`, `GITHUB_ID`, `GITHUB_SECRET`. Vlerat private nuk ruhen në Git.

## Kufizimet dhe hapi i ardhshëm
- Prova në dy telefona nuk është kryer. Do ta bëj me llogaritë fiktive të projektit. Në databazën e prodhimit ekziston një profil i krijuar nga hyrja me GitHub, por hyrja, rifreskimi dhe dalja nuk janë dokumentuar si provë.
- Tri rastet përdorin sesion të simuluar. Hyrja reale me përdorues dhe fjalëkalim provohet në shfletues nga `tests/week12.spec.ts`, vetëm në databazën lokale.
- Migrimi 006 u aplikua në Neon production më 24.12.2026 ([raporti](docs/migrimi-006.md)). Provat atje ishin pa ndryshim të dhënash; një pranim i ri i plotë në production nuk u krye.
- Vercel publikon pa pritur CI-në. Hapi i ardhshëm është që publikimi të lejohet vetëm pasi testet të kalojnë.

## Përdorimi i AI
AI (Claude) shkroi testet, workflow-n, filtrin dhe këtë raport, ekzekutoi komandat e mësipërme dhe eksperimentin me gabimin e përkohshëm. Rezultatet vijnë nga ekzekutime reale. Prova ime personale në telefon mbetet për t’u kryer dhe nuk paraqitet si e përfunduar.
