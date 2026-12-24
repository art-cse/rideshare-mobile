# Udhëzuesi i demonstrimit dhe i mbrojtjes

Hapat dhe pyetjet janë për t’u ushtruar para demonstrimit. Çdo rezultat “pritet” derisa të provohet personalisht.

## Përgatitja

1. Hap https://rideshare-mobile-five.vercel.app në dy telefona, ose në një telefon dhe një dritare private në kompjuter.
2. Hyr te `/panel`: në njërin si `dreni` (shofer), në tjetrin si `arta` (udhëtare). Fjalëkalimet janë në skedarin lokal `.env.local-accounts.txt`; mos i shfaq në projektor.
3. Si `dreni`, te “Shto udhëtim”, krijo një udhëtim fiktiv: Gjilan → AAB, 08:00, vendtakimi “Stacioni”, **1 vend**.
4. Për garën e vendit të fundit duhet një udhëtar i dytë: hyrja me GitHub.

## Demonstrimi, rreth 5 minuta

| Hapi | Çfarë bën | Çfarë pritet | Çfarë thua |
| --- | --- | --- | --- |
| 1 | Hap listën, filtro “Gjilan” | Vetëm udhëtimet nga Gjilani | “Studenti gjen shpejt kush udhëton nga qyteti i tij.” |
| 2 | `arta`: detajet → Kërko vend → Dërgo kërkesën | “Në pritje”, ende 1 vend | “Kërkesa nuk e zë vendin. Vendos shoferi.” |
| 3 | `dreni`: prit pa rifreskuar | Kërkesa shfaqet brenda disa sekondash | “Ekrani e rilexon gjendjen rreth çdo 5 sekonda.” |
| 4 | `dreni`: Prano kërkesën | Te të dy “U pranua” dhe 0 vende | “Statusi dhe vendet ndryshojnë bashkë.” |
| 5 | `arta`: hap zilen | Një njoftim që hap këtë kërkesë | “Njoftimi ruhet bashkë me pranimin.” |
| 6 | Udhëtari i dytë hap të njëjtin udhëtim | “Nuk ka vende të lira”, buton joaktiv | “Vendi i fundit u zu.” |
| 7 | Kalo telefonin në Airplane Mode dhe rifresko listën | Lista e ruajtur me kohën e kopjes | “Offline lexohet vetëm lista publike.” |

### Rasti i vështirë: dy kërkesa për një vend

1. Krijo një udhëtim tjetër me 1 vend. `arta` dhe udhëtari i dytë dërgojnë kërkesë **para** çdo pranimi.
2. `dreni` pranon të parën, pastaj të dytën.
3. Pritet: e dyta jep “Nuk ka mjaft vende të lira për këtë kërkesë.” dhe mbetet në pritje. Vendet mbeten 0.

### Veprimi pa leje

1. Krijo një kërkesë te një udhëtim i `lira`. Shëno numrin e saj nga atributi `data-request-id` te paneli i `lira`.
2. Hyr si `dreni` me një kërkesë tjetër në pritje. Në DevTools ndrysho vlerën e fushës së fshehur `id` te formulari i pranimit dhe dërgoje.
3. Pritet: “Nuk ke leje për këtë kërkesë.” Kërkesa e `lira` nuk ndryshon.

Nëse një hap dështon, thuaje hapur çfarë prite dhe çfarë ndodhi, dhe shënoje në raport.

## Pyetje të mundshme

**Pse nuk mjafton fshehja e butonit?**
Kërkesa mund të dërgohet edhe pa buton, p.sh. nga DevTools. Serveri e merr identitetin nga sesioni, rolin nga databaza dhe kontrollon nëse udhëtimi është i shoferit.

**Ku është dallimi mes autentikimit dhe autorizimit?**
Autentikimi tregon kush je. Autorizimi vendos çfarë të lejohet. Beni është shofer i vërtetë, por nuk mund të pranojë kërkesat e Dritonit.

**Si mbrohet vendi i fundit?**
Funksioni SQL përdor `SELECT … FOR UPDATE` mbi udhëtimin. Pranimi i dytë pret derisa i pari të përfundojë, pastaj lexon 0 vende dhe refuzohet.

**Çfarë ndodh nëse shoferi klikon dy herë?**
Funksioni pranon vetëm kërkesat në pritje. Klikimi i dytë gjen statusin “pranuar” dhe nuk ul vende.

**Çfarë ndodh nëse diçka dështon në mes?**
Vendet, statusi dhe njoftimi shkruhen në një transaksion. Nëse njëri dështon, kthehen të gjitha mbrapsht.

**Si shmanget SQL injection?**
Vlerat dërgohen si parametra dhe nuk bashkohen me tekstin SQL. ID-ja kontrollohet edhe para pyetjes.

**Pse polling dhe jo WebSocket?**
Vercel nuk mban lidhje të hapura me lehtësi dhe pesë sekonda mjaftojnë këtu. Leximi i ri nis pasi mbaron i mëparshmi, prandaj kërkesat nuk mbivendosen.

**Çfarë ruhet offline?**
Vetëm lista publike dhe faqja offline. Kërkesat private nuk ruhen, që të mos mbeten në telefon pas daljes.

**Çfarë është ndërfaqja optimiste?**
Ylli mbushet menjëherë, para përgjigjes së serverit. Nëse serveri dështon, ylli dhe numri kthehen mbrapsht dhe ofrohet riprovimi.

**Çfarë përmirësove te performanca?**
Zilja shfaqej vonë dhe e shtynte faqen 44 px. Vendi i saj tani rezervohet nga fillimi. CLS ra nga 0,0431 në 0 në tri matje me Lighthouse para dhe tri pas.

**Si e di që versioni publik është ai i testuar?**
Krahasoj SHA-në e commit-it te GitHub Actions me atë të deployment-it në Vercel.

**Çfarë bëri AI dhe çfarë bëre ti?**
Përgjigju me të vërtetën dhe me shembuj të tu. Raportet tregojnë që AI ndihmoi me kodin, testet dhe tekstin.

## Para mbrojtjes: provoje vetë

- Gjej te `aplikacioni/migrations/006-request-acceptance.sql` rreshtin `FOR UPDATE`, kontrollin e pronarit dhe kontrollin e vendeve.
- Ekzekuto `npm test -- tests/pranim.test.ts` dhe shpjego secilin nga tri rastet.
- Përsërite një matje Lighthouse në Chrome.
- Bëje demonstrimin një herë të plotë me kohëmatës.
