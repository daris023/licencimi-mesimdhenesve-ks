# Platforma e Licencimit të Mësimdhënësve (Kosovë)

Ndërfaqja: **React + Vite + TypeScript + Tailwind + shadcn/ui** (`frontend/`). Backend: **Supabase** (Postgres, Auth, Storage, Edge Function) (`supabase/`).

## Çfarë ka brenda
- **Kandidati:** regjistrim/hyrje me email, profil dhe diplomë, mësime me foto/PDF, provim ushtrimor, regjistrim në sesion, provim zyrtar online (nota në server), certifikatë me kod verifikimi.
- **Administratori:** përdorues + verifikim diplomash, mësime (foto/PDF), banka e pyetjeve (CRUD + statistika vështirësie/ekspozimi), sesione provimi, përpjekje me sinjalizime sigurie, certifikata (shfuqizim), cilësime provimi, regjistër veprimesh.
- **Super-administratori:** krijon administratorë të rinj vetë, ndryshon role, rivendos fjalëkalime.
- **Publik:** faqe për verifikimin e certifikatës me kod (`/verify`).

## Siguria
- Përgjigjet e sakta jetojnë në tabelë të veçantë; kandidati nuk mund t'i lexojë kurrë (RLS + pa të drejta).
- Çdo kandidat merr **50 pyetje të ndryshme nga banka me 100**, me renditje pyetjesh dhe alternativash të përzier; pyetjet jepen me kontroll ekspozimi.
- Nota dhe koha llogariten **në server**.
- Roli vendoset vetëm nga serveri. Regjistrimi publik krijon vetëm kandidatë.
- **Administratorët kërkojnë MFA (TOTP)**: detyrohet nga ndërfaqja dhe nga baza (`is_admin()` kërkon `aal2`) dhe nga funksioni `admin-users`.
- Provimi zyrtar: vetëm për të verifikuarit, të regjistruarit në sesion, brenda dritares kohore, me limit përpjekjesh. Regjistrohen daljet nga dritarja, kopjimi, ngjitja; filigram me emrin e kandidatit.
- **Tema e provimit:** administratori zgjedh për çdo sesion temën (shkruhet në certifikatë dhe shfaqet te verifikimi publik), temat e pyetjeve dhe numrin e tyre.
- **Një pyetje në herë** (stil mësimi): në provimin zyrtar serveri dërgon vetëm pyetjen aktuale, me kohë për secilën (parazgjedhje 90 s, ndryshohet te Cilësime) dhe pa kthim mbrapa. Përgjigjet nuk tregohen gjatë zgjidhjes; rezultati del vetëm pas dorëzimit (në provimin zyrtar pa përgjigjet e sakta).
- **Foto te pyetjet:** administratori mund t'i shtojë pyetjes një foto; kandidati e sheh vetëm kur e ka atë pyetje përpara.
- **Kodi i sallës:** provimi zyrtar hapet vetëm me kodin që shpall mbikëqyrësi.
- **Një pajisje:** provimi zyrtar lidhet me hyrjen ku nisi; ndërrimin e lejon vetëm administratori (Përpjekje → Lejo pajisje tjetër).
- **Mbyllje për shkelje:** pas 3 daljeve nga dritarja (ndryshohet te Cilësime) provimi mbyllet si i pakaluar.
- Regjistri i veprimeve (audit) nuk mund të ndryshohet ose fshihet. Diplomat dhe materialet ruhen privatisht.
- CSP dhe header të tjerë sigurie te `frontend/public/_headers`.

### Kufizime të ndershme
Provimi në shfletues **nuk mund të parandalojë** fotografimin e ekranit ose një pajisje tjetër. Për provim shtetëror me rëndësi të lartë, mbajeni në **qendra të mbikëqyrura** me kontroll identiteti. Sinjalizimet janë tregues për shqyrtim, jo prova. Edhe numërimi i daljeve nga dritarja vjen nga shfletuesi, pra një kandidat me njohuri teknike mund ta bllokojë; prandaj kodi i sallës dhe mbikëqyrja mbeten të nevojshme.

## Zhvillimi lokal
```bash
cd frontend
npm ci
npm run dev        # http://localhost:5173
npm run build      # prodhon frontend/dist
```
Vlerat e Supabase (URL dhe çelësi publik) janë te `frontend/src/config.ts`. Asnjëherë çelësi `service_role`.

## Vendosja (Netlify)
`netlify.toml` e bën gjithçka: lidhni repon e GitHub me Netlify (Add new project → Import from Git). Netlify do të ekzekutojë `npm ci && npm run build` te `frontend/` dhe do të publikojë `dist`. Alternativë pa Git: ekzekutoni `npm run build` dhe tërhiqni folderin `frontend/dist` te Netlify.
Pas vendosjes:
1. **Supabase → Authentication → URL Configuration:** vendosni adresën e faqes te Site URL dhe Redirect URLs.
2. Funksioni `admin-users` pranon thirrje vetëm nga adresat e listuara (`ALLOWED_ORIGINS`, parazgjedhje në kod). Shtoni domenin e ri përmes variablës së mjedisit të funksionit.
3. **SMTP i vetë** (emaili i Supabase ka limit shumë të ulët), **CAPTCHA** te regjistrimi, konfirmimi i emailit, gjatësia minimale e fjalëkalimit 10, kopjet rezervë (Supabase Pro).

## Baza e të dhënave (Supabase)
SQL në `supabase/`: `01_schema.sql`, `02_seed_lessons.sql`, `03_seed_questions.sql`, `04_lesson_files.sql`, `05_exam_theme_and_anticheat.sql`, `06_one_question_at_a_time.sql`, `07_question_images.sql`, `08_no_instant_answers.sql`. Pas skemës vlen edhe: `grant usage on schema public to supabase_auth_admin; grant execute on function public.handle_new_user() to supabase_auth_admin;` (pa këtë regjistrimi dështon). Funksioni: `supabase/functions/admin-users`. Testi i skemës: `node tests/schema.test.mjs` (PGlite).

## Super-administratori: krijimi dhe ndërrimi
- I pari: regjistrohuni, pastaj te SQL Editor: `update public.profiles set role='super_admin', verification_status='verified' where lower(email)=lower('EMAILI');`
- Ndërrimi: super-administratori krijon një tjetër (Administratorët → Krijo administrator, ose Përdorues → Roli). I riu hyn, aktivizon MFA, dhe çaktivizon/ul llogarinë e vjetër (një super-administrator nuk e ndryshon vetë llogarinë e vet). Rekomandohen 2 super-administratorë.
- **Humbja e MFA:** pronari i projektit Supabase fshin faktorin te Authentication → Users → përdoruesi → MFA. Ruani çelësin tekst që shfaqet poshtë QR-së.

## Dorëzimi te Ministria
Dorëzoni edhe pronësinë teknike: transferoni projektin Supabase (Settings → General → Transfer project), llogarinë e hosting-ut dhe domenin, kodin dhe këtë README.

## Para përdorimit zyrtar
- Ekspertët e Ministrisë duhet të **rishikojnë dhe zëvendësojnë** mësimet dhe pyetjet shembull. Rekomandohen **300+ pyetje provimi**.
- Logoja: zëvendësojeni me atë që jep Ministria (`frontend/public/`, `LOGO_URL` te `config.ts`).
- Kontrolloni përputhjen me ligjin për mbrojtjen e të dhënave personale (numri personal, diploma) dhe publikoni politikë privatësie.
- Testoni ngarkesën për ditën e provimit.
