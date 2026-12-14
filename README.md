# Platforma e Licencimit të Mësimdhënësve (Kosovë)

Aplikacion web (HTML/JS) + Supabase (Postgres, Auth, Storage, Edge Function).

## Gjendja aktuale (14.12.2026)
- Projekti Supabase **`licencimi-mesimdhenesve-ks`** (ref `kscnzhsannpcpljexwwl`, Frankfurt) është krijuar. Skema, 9 temat, 12 mësimet dhe 130 pyetjet (100 provim + 30 ushtrim) janë aplikuar. Funksioni `admin-users` është publikuar.
- `web/config.js` është lidhur me këtë projekt (vetëm çelësi publik).
- **Mbetet për t'u bërë:** SMTP i vetë, CAPTCHA, konfirmimi i emailit, super-administratori i parë (hapi 6 më poshtë) dhe publikimi i `web/` në hosting.
- Për të liruar vendin në Supabase u pauzua projekti `ekrealestate` (organizata `ekrealestate`). Rinisja: dashboard → projekti → Restore.

## Çfarë ka brenda
- **Kandidati:** regjistrim/hyrje me email, profil, ngarkim diplome, mësime, provim ushtrimor, regjistrim në sesion, provim zyrtar online, rezultat, certifikatë me kod verifikimi.
- **Administratori:** përdorues + verifikim diplomash, mësime (CRUD), banka e pyetjeve (CRUD + statistika vështirësie/ekspozimi), sesione provimi, përpjekje me sinjalizime sigurie, certifikata (shfuqizim), cilësime provimi, regjistër veprimesh.
- **Super-administratori:** krijon administratorë të rinj vetë (me fjalëkalim të përkohshëm), ndryshon role, rivendos fjalëkalime.
- **Publik:** faqe për verifikimin e certifikatës me kod.

## Siguria (e verifikuar me test në Postgres)
- Përgjigjet e sakta jetojnë në tabelë të veçantë; kandidati nuk mund t'i lexojë kurrë (RLS + pa të drejta).
- Çdo kandidat merr **50 pyetje të ndryshme nga banka me 100**, me renditje pyetjesh dhe alternativash të përzier; pyetjet jepen me kontroll ekspozimi (më pak të përdorurat kanë përparësi).
- Nota dhe koha llogariten **në server**; klienti s'mund ta ndryshojë rezultatin.
- Roli (kandidat/admin/super) vendoset vetëm nga server; `role` në regjistrim injorohet.
- Provimi zyrtar: vetëm për të verifikuarit, të regjistruarit në sesion, brenda dritares kohore, me limit përpjekjesh dhe pritje mes tyre.
- Regjistrimi i ngjarjeve: dalje nga dritarja, kopjim, ngjitje, klik i djathtë, printim, dalje nga ekrani i plotë. Filigram me emrin e kandidatit.
- Regjistri i veprimeve nuk mund të ndryshohet ose fshihet.
- Diplomat ruhen privatisht (vetëm pronari dhe administratorët).

### Kufizime të ndershme
Provimi në shfletues **nuk mund të parandalojë** fotografimin e ekranit ose një pajisje tjetër. Për provim shtetëror me rëndësi të lartë, mbajeni në **qendra të mbikëqyrura** me kontroll identiteti, dhe përdorni platformën për regjistrim, pyetje, notim dhe certifikata. Sinjalizimet e ngjarjeve janë tregues për shqyrtim, jo prova.

## Vendosja hap pas hapi
1. **Krijoni projektin Supabase** (rajoni `eu-central-1`, Frankfurt). Nëse keni arritur kufirin e projekteve falas, pauzoni ose fshini një projekt tjetër.
2. **SQL Editor:** ekzekutoni me radhë `supabase/01_schema.sql`, `02_seed_lessons.sql`, `03_seed_questions.sql`, `04_lesson_files.sql` (foto dhe PDF).
   Pas `01_schema.sql` shtoni gjithashtu: `grant usage on schema public to supabase_auth_admin; grant execute on function public.handle_new_user() to supabase_auth_admin;` (pa këtë, regjistrimi dështon me "Database error saving new user"). Kjo është tashmë e aplikuar në projektin aktual.
3. **Authentication → Settings:**
   - Aktivizoni konfirmimin e emailit (Confirm email).
   - Gjatësia minimale e fjalëkalimit: 10.
   - Vendosni *Site URL* dhe *Redirect URLs* me adresën e faqes tuaj.
   - **Konfiguroni SMTP të vetin** (p.sh. Resend). Emaili i brendshëm i Supabase ka limit shumë të ulët dhe nuk mjafton për mijëra kandidatë.
   - Aktivizoni CAPTCHA (Turnstile/hCaptcha) për regjistrim.
4. **Edge Function:** `supabase functions deploy admin-users` (skedari `supabase/functions/admin-users/index.ts`). Lëreni "Verify JWT" të aktivizuar.
5. **Konfigurimi i faqes:** te `web/config.js` vendosni `SUPABASE_URL` dhe çelësin publik (`anon`/`publishable`). Asnjëherë `service_role`.
6. **Super-administratori i parë:** regjistrohuni te faqja me emailin tuaj, konfirmoni emailin, pastaj te SQL Editor:
   ```sql
   update public.profiles set role = 'super_admin', verification_status = 'verified'
   where lower(email) = lower('EMAILI-JUAJ@domain');
   ```
   Pas kësaj, krijoni administratorët e tjerë nga **Administratorët → Krijo administrator**.
7. **Publikimi i faqes:** ngarkoni folderin `web/` në Cloudflare Pages ose Netlify (skedari `_headers` përfshin CSP dhe header të tjerë sigurie). Përdorni HTTPS dhe domen të institucionit.
8. **Logo:** vendosni logon zyrtare (që jep Ministria) te `web/` dhe ndryshoni `LOGO_URL` te `config.js`. Logoja e përfshirë është e përkohshme dhe origjinale.

## Dorëzimi te Ministria (kur shitet platforma)
Sistemi është ndërtuar që Ministria ta administrojë vetë pa ju:
1. Hyni si super-administrator → **Administratorët → Krijo administrator** → zgjidhni rolin **Super-administrator** për personin e caktuar nga Ministria (emaili institucional + fjalëkalim i përkohshëm). Rekomandohen **2 super-administratorë** të Ministrisë, që asnjëherë të mos mbetet pa qasje.
2. Personi hyn me fjalëkalimin e përkohshëm, **detyrohet ta ndryshojë menjëherë**, dhe nga ai moment krijon vetë administratorët e tjerë, ndryshon role, rivendos fjalëkalime dhe çaktivizon llogari.
3. Super-administratori i Ministrisë hyn te **Përdorues** dhe çaktivizon ose ulet rolin e llogarisë suaj (një super-administrator nuk mund ta ndryshojë vetë llogarinë e vet, por një tjetër mundet). Kështu ju nuk keni më qasje në panel.
4. Dorëzoni edhe pronësinë teknike, përndryshe kontrolli i vërtetë mbetet te ju:
   - **Supabase:** transferoni projektin te organizata e Ministrisë (Dashboard → Settings → General → Transfer project) ose shtoni një pronar të ri dhe hiqeni veten.
   - **Hosting dhe domeni** (Cloudflare/Netlify): transferoni llogarinë ose pronësinë.
   - Dorëzoni këtë folder (kodi) dhe README.
5. Nëse humbet qasja e të gjithë super-administratorëve, rikuperimi bëhet vetëm nga pronari i projektit Supabase me një rresht SQL (`update public.profiles set role='super_admin' where lower(email)=lower('...')`).

## Para përdorimit zyrtar
- Ekspertët e Ministrisë duhet të **rishikojnë dhe zëvendësojnë** mësimet dhe pyetjet shembull. Rekomandohen **300+ pyetje provimi** (më pak mbivendosje mes kandidatëve). Paneli paralajmëron nëse banka është nën 100.
- Kontrolloni përputhjen me ligjin për mbrojtjen e të dhënave personale (numri personal, diploma) dhe publikoni politikë privatësie.
- Aktivizoni kopjet rezervë (Supabase Pro: PITR) dhe monitorim.
- Testoni ngarkesën për ditën e provimit (shumë kandidatë njëkohësisht).

## Testi i skemës
`tests/schema.test.mjs` ekzekuton gjithë skemën në Postgres lokal (PGlite) dhe kontrollon rregullat e sigurisë.
