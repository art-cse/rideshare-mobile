# Migrimi 006: aplikimi, kopja rezervë dhe kthimi

Gjendja: **aplikuar në production më 24.12.2026, 13:31 UTC.**

| Kontrolli | Rezultati |
| --- | --- |
| Databaza e saktë | 11 udhëtimet e databazës ishin identike me faqen publike |
| Kopja rezervë | U rikthye në PostgreSQL 18 lokal; 6 tabelat u përputhën me production |
| Versioni | 003 → 006 në një transaksion |
| Rreshtat | Të pandryshuar në të 6 tabelat |
| Funksioni | Pronari, lejet, `search_path` dhe `SECURITY INVOKER` të pandryshuara |
| Integriteti | 0 vende negative, 0 kërkesa pa udhëtim ose profil, 0 dublikata aktive |
| Provat pa ndryshim të dhënash | 4 thirrje të funksionit dhe 11 adresa të faqes kaluan |
| Kthimi | Nuk u nevojit |

Hapat më poshtë ruhen për përsëritje ose kthim.

Migrimi zëvendëson vetëm funksionin `rideshare_request_action`. Nuk ndryshon tabela, kolona ose rreshta. Kodi i publikuar punon me të dy versionet, prandaj nuk kërkohet deploy.

Komandat ekzekutohen në PowerShell nga `aplikacioni/`, me Docker të nisur dhe në të njëjtin terminal.

## 1. Lidhja dhe kontrolli

```powershell
$line = (Get-Content .env.local | Select-String '^DATABASE_URL=').Line
$env:MIGRATION_DATABASE_URL = ($line -replace '^DATABASE_URL=','').Trim('"') -replace '-pooler',''
$dbHost = ([uri]$env:MIGRATION_DATABASE_URL).Host
node scripts/migrate-006.mjs check
```

Vazhdo vetëm nëse shfaqet `function version 003`. Nëse lidhja skadon, provo përsëri: Neon mund të jetë duke u zgjuar.

## 2. Kopja rezervë

```powershell
$backup = "$HOME\rideshare-backups"; New-Item -ItemType Directory -Force $backup | Out-Null
docker run --rm -e MIGRATION_DATABASE_URL -v "${backup}:/backup" postgres:18-alpine sh -c 'pg_dump "$MIGRATION_DATABASE_URL" -Fc --no-owner --schema=public -f /backup/para-006.dump && pg_restore -l /backup/para-006.dump | grep -c "TABLE DATA"'
```

Pritet numri `6`. Skedari përmban të dhëna përdoruesish dhe hash-e fjalëkalimesh: mbaje jashtë repository-t dhe mos e ndaj. Për ta rikthyer jashtë Neon, krijo fillimisht rolet `neondb_owner`, `cloud_admin` dhe `neon_superuser` në databazën bosh, hiq skemën `public`, pastaj përdor `pg_restore --no-owner --exit-on-error`. Si mbrojtje shtesë mund të krijohet një degë në Neon Console.

## 3. Aplikimi

```powershell
node scripts/migrate-006.mjs up "--confirm=$dbHost"
node scripts/migrate-006.mjs check
```

Skripti punon në një transaksion. Bën COMMIT vetëm nëse versioni fillestar është 003, versioni i ri është 006 dhe pronari, lejet dhe të gjithë rreshtat janë të pandryshuar. Përndryshe bën ROLLBACK.

## 4. Kthimi

```powershell
node scripts/migrate-006.mjs down "--confirm=$dbHost"
```

Kthen funksionin e mëparshëm pa prekur rezervimet e bëra ndërkohë. **Mos e rikthe kopjen rezervë mbi production për të zhbërë këtë migrim**, sepse do të humbisnin të dhënat e reja. Kopja përdoret vetëm për humbje të dhënash, së pari në një databazë të veçantë.

Në fund: `Remove-Item Env:MIGRATION_DATABASE_URL`.
