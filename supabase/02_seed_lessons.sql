-- Temat dhe mësimet FILLESTARE (shembull cilësor). Duhet të rishikohen dhe zëvendësohen nga Ministria.
insert into public.topics (slug, name, sort_order) values
 ('ped','Pedagogji',1),('did','Didaktikë',2),('vle','Vlerësim në arsim',3),('psi','Psikologji e zhvillimit',4),
 ('leg','Legjislacion dhe etikë arsimore',5),('inc','Arsim gjithëpërfshirës',6),('tik','TIK në mësimdhënie',7),
 ('gjs','Gjuha shqipe (kompetenca gjuhësore)',8),('mat','Matematikë (kompetenca bazë)',9);

create or replace function public._sl(p_topic text, p_ord int, p_title text, p_min int, p_body text) returns void
language sql as $$
  insert into public.lessons (topic_id, title, minutes, sort_order, body)
  select id, p_title, p_min, p_ord, p_body from public.topics where slug = p_topic
$$;

select public._sl('ped',1,'Qasjet themelore në mësimdhënie',12,
'Mësimdhënia e përqendruar te nxënësi e vendos nxënësin në qendër të procesit. Mësuesi është udhëheqës dhe lehtësues, jo vetëm transmetues i informacionit.

PIKAT KYÇE
• Njohja e nivelit paraprak të nxënësve para çdo njësie të re.
• Aktivizimi i nxënësit: pyetje, diskutim, punë në grupe, zgjidhje problemesh.
• Lidhja e përmbajtjes me përvojën e jetës së përditshme.
• Kthimi i informacionit (feedback) i shpeshtë dhe konstruktiv.

QASJA E PËRQENDRUAR TE MËSUESI vs. TE NXËNËSI
Në qasjen tradicionale mësuesi flet dhe nxënësit dëgjojnë. Në qasjen moderne nxënësit ndërtojnë njohuri vetë me udhëzimin e mësuesit. Hulumtimet tregojnë se nxënësit mbajnë mend më shumë kur janë aktivë në proces.

PYETJE PËR REFLEKTIM
Çfarë përqindje e orës sime flet nxënësi? Si e di që të gjithë e kanë kuptuar?');

select public._sl('ped',2,'Menaxhimi i klasës',10,
'Klasa e menaxhuar mirë ka rregulla të qarta, pasoja të parashikueshme dhe marrëdhënie respekti.

PARIMET
1. Rregullat krijohen së bashku me nxënësit dhe janë të pak (3–5), të formuluara pozitivisht ("Dëgjojmë kur flet dikush", jo "Mos flisni").
2. Parandalimi është më efektiv se ndëshkimi: fillim i qartë i orës, rutina, kalime të shpejta mes aktiviteteve.
3. Qëndrueshmëria: rregulli vlen njësoj për të gjithë, çdo ditë.
4. Pasojat janë logjike dhe të qeta; nuk poshtërohet nxënësi para klasës.
5. Marrëdhënia: njohja e emrave, interesimi për nxënësin, lavdërimi specifik.

KUR NXËNËSI PRISHET
Përdor sinjale jo-verbale, afrohu, përmend sjelljen (jo personin), jep zgjedhje, dhe bisedo privatisht pas orës nëse vazhdon.');

select public._sl('did',1,'Planifikimi i orës mësimore',14,
'Plani i orës është udhërrëfyesi i mësuesit. Ai nuk është formalitet, por mjet për të arritur rezultatet.

ELEMENTET E PLANIT
• Rezultatet e të nxënit: çfarë do të dijnë dhe do të mund të bëjnë nxënësit në fund të orës (të matshme, të lidhura me programin).
• Njohuritë paraprake që nevojiten.
• Aktivitetet: hyrja/motivimi, zhvillimi, konsolidimi, përmbyllja.
• Mjetet dhe materialet.
• Koha për çdo aktivitet.
• Mënyra e vlerësimit (si e di se u arritën rezultatet).

TAKSONOMIA E BLOOM-it
Rezultatet shprehen me folje të matshme: të kujtojë, të kuptojë, të zbatojë, të analizojë, të vlerësojë, të krijojë. Shmang foljet e paqarta si "të dijë" ose "të kuptojë mirë".

SHEMBULL
Rezultat i mirë: "Nxënësi mbledh thyesa me emërues të ndryshëm duke gjetur emëruesin e përbashkët." Rezultat i dobët: "Nxënësi mëson thyesat."');

select public._sl('did',2,'Diferencimi i mësimdhënies',11,
'Nxënësit mësojnë me ritme, interesa dhe nivele të ndryshme. Diferencimi është përshtatja e mësimit sipas këtyre nevojave, pa ulur pritshmëritë.

NGA MUND TË DIFERENCOHET
• Përmbajtja: materiale në nivele të ndryshme leximi.
• Procesi: aktivitete me mbështetje të ndryshme (shembuj të zgjidhur, udhëzime shtesë).
• Produkti: nxënësit tregojnë njohurinë në mënyra të ndryshme (shkrim, skemë, prezantim).
• Mjedisi: grupe fleksibël, qoshe pune.

NDRYSHIMI NGA INDIVIDUALIZIMI
Diferencimi bëhet brenda klasës për grupe nxënësish; individualizimi është plan i veçantë për një nxënës.');

select public._sl('vle',1,'Vlerësimi formues dhe përmbledhës',12,
'VLERËSIMI FORMUES zhvillohet gjatë procesit dhe ka për qëllim të përmirësojë mësimin: pyetje gjatë orës, vëzhgim, detyra të shkurtra, kthim informacioni. Zakonisht nuk jepet notë.

VLERËSIMI PËRMBLEDHËS zhvillohet në fund të një njësie ose periudhe dhe jep përfundim për arritjet: test, projekt, provim. Zakonisht jepet notë.

KRITERET E VLERËSIMIT TË MIRË
• Vlefshmëri: mat atë që duhet të matë.
• Besueshmëri: rezultati është i njëjtë nëse vlerësohet nga dikush tjetër ose në kohë tjetër.
• Drejtësi: i njëjti standard për të gjithë.
• Transparencë: nxënësit i dinë kriteret paraprakisht (rubrika).

KTHIMI I INFORMACIONIT
Feedback-u efektiv është specifik, i kohës dhe tregon hapin e radhës. "Mirë" nuk ndihmon; "Argumenti yt është i qartë, por mungon shembulli" ndihmon.');

select public._sl('psi',1,'Zhvillimi kognitiv i fëmijës',13,
'Fëmijët kalojnë nëpër faza zhvillimi dhe mënyra e të menduarit të tyre ndryshon me moshën.

FAZAT SIPAS PIAGET-it (të thjeshtuara)
• Sensomotore (0–2 vjeç): njohja përmes shqisave dhe lëvizjes.
• Paraoperacionale (2–7): të menduarit simbolik, loja, egocentrizmi.
• Operacione konkrete (7–11): logjika mbi objekte konkrete, ruajtja e sasisë, klasifikimi.
• Operacione formale (11+): të menduarit abstrakt dhe hipotetik.

VIGOTSKI DHE ZONA E ZHVILLIMIT TË AFËRT
Ajo që nxënësi nuk mund ta bëjë vetë, por mund ta bëjë me ndihmën e një të rrituri ose shoku më të aftë. Mësimdhënia më efektive vepron pikërisht në këtë zonë dhe jep mbështetje (skela) që hiqet gradualisht.

NDIKIMI NË KLASË
Përshtat kompleksitetin e detyrave me fazën e zhvillimit, përdor shembuj konkretë për moshat e vogla dhe jep kohë për reflektim.');

select public._sl('leg',1,'Profesionet e rregulluara dhe licencimi',10,
'Profesionet e rregulluara janë ato ku ushtrimi kërkon kualifikim të caktuar dhe licencë shtetërore, për shkak të ndikimit në interesin publik. Në këto profesione renditen mjekët, juristët, arkitektët dhe sipas legjislacionit përkatës edhe mësimdhënësit.

RRJEDHA E PROPOZUAR PËR MËSIMDHËNËSIT E RINJ
1. Diplomimi në programin përkatës.
2. Provimi Shtetëror.
3. Licenca e përkohshme (e drejta e aplikimit në konkurset për punësim).
4. Viti i praktikës me mentor dhe vlerësim.
5. Licenca e karrierës (5 vjet).
6. Rilicencimi me zhvillim profesional.

SHËNIM PËR ADMINISTRATORËT
Ky tekst është shembull. Teksti ligjor zyrtar, afatet dhe përjashtimet (p.sh. për mësimdhënësit që tashmë ushtrojnë profesionin) duhet të futen nga burimi zyrtar i Ministrisë.');

select public._sl('leg',2,'Etika profesionale e mësimdhënësit',9,
'Mësuesi ka përgjegjësi të veçantë ndaj nxënësve, prindërve dhe shoqërisë.

PARIMET ETIKE
• Interesi më i mirë i fëmijës është prioritet.
• Trajtim i barabartë: pa diskriminim për shkak të gjinisë, etnisë, gjuhës, besimit, aftësisë së kufizuar ose gjendjes sociale.
• Konfidencialiteti i të dhënave të nxënësve (notat, gjendja familjare, shëndetësore).
• Kufijtë profesionalë: marrëdhënie respektuese, pa favorizim, pa dhunë fizike ose psikologjike.
• Integriteti: pa pranim dhuratash që ndikojnë vlerësimin, pa korrupsion.
• Raportimi i dyshimeve për abuzim ose rrezik ndaj fëmijës te organet kompetente.

KONVENTA PËR TË DREJTAT E FËMIJËS (OKB)
Garanton të drejtën për arsim, mbrojtje nga dhuna dhe të drejtën për t''u dëgjuar në çështjet që i prekin.');

select public._sl('inc',1,'Arsimi gjithëpërfshirës',12,
'Arsimi gjithëpërfshirës siguron që çdo fëmijë, përfshirë ata me aftësi të kufizuara, nevoja të veçanta ose nga grupe të margjinalizuara, mëson së bashku me bashkëmoshatarët në shkollën e zakonshme me mbështetje të përshtatshme.

KOMPONENTËT
• Përshtatje e mjedisit dhe materialeve (qasje fizike, materiale në shkronja të mëdha, teknologji ndihmëse).
• Plani Individual i Arsimimit (PIA) për nxënës me nevoja të veçanta.
• Bashkëpunim me asistentin, psikologun, pedagogun dhe prindërit.
• Pritshmëri të larta për të gjithë, me mbështetje të ndryshme.
• Mjedis ku diversiteti vlerësohet dhe bullizmi parandalohet.

NDRYSHIMI
Integrimi kërkon që fëmija të përshtatet me shkollën; gjithëpërfshirja kërkon që shkolla të përshtatet me fëmijën.');

select public._sl('tik',1,'Përdorimi i teknologjisë në mësim',9,
'Teknologjia ndihmon kur ka qëllim pedagogjik, jo si zëvendësim i mësimdhënies.

PARIME
• Fillo me rezultatin e të nxënësit, pastaj zgjidh mjetin.
• Përdor burime të besueshme dhe mëso nxënësit të vlerësojnë burimet.
• Mbro të dhënat personale; mos ngarko emra dhe foto të nxënësve në platforma pa leje.
• Siguria në internet: fjalëkalime të forta, kujdes ndaj mashtrimeve, sjellje e përgjegjshme online.
• Barazia e qasjes: mos supozo se çdo nxënës ka pajisje ose internet në shtëpi.');

select public._sl('gjs',1,'Kompetenca gjuhësore: drejtshkrimi dhe struktura',12,
'Mësuesi është model gjuhësor. Gjuha standarde shqipe përdoret në mësim, me kujdes ndaj drejtshkrimit dhe qartësisë.

ELEMENTET
• Pjesët e ligjëratës: emri, mbiemri, folja, ndajfolja, parafjala, lidhëza, ppjesëza, pasthirrma.
• Fjalia e thjeshtë dhe e përbërë; nënrenditja dhe bashkërenditja.
• Shenjat e pikësimit: pika, presja, pikëpyetja, thirrja, dy pikat, thonjëzat.
• Shkrimi i shkronjave të mëdha: në fillim të fjalisë, emrat e përveçëm.
• Shkronjat e veçanta të alfabetit shqip: ë, ç dhe grupet dh, gj, ll, nj, rr, sh, th, xh, zh.');

select public._sl('mat',1,'Kompetenca bazë matematikore: thyesat, përqindjet, proporcionet',15,
'THYESAT
Për të mbledhur thyesa me emërues të ndryshëm gjejmë emëruesin e përbashkët: 1/2 + 1/3 = 3/6 + 2/6 = 5/6.
Për shumëzim: numërues me numërues, emërues me emërues: 2/3 × 3/4 = 6/12 = 1/2.
Për pjesëtim: shumëzojmë me të anasjellën: 1/2 : 1/4 = 1/2 × 4/1 = 2.

PËRQINDJET
p% e një numri N është N × p / 100. Shembull: 20% e 150 është 30.

PROPORCIONET
Nëse 3 libra kushtojnë 12 €, 5 libra kushtojnë 12 : 3 × 5 = 20 €.

SHËNIM
Mësuesi duhet të shpjegojë jo vetëm procedurën, por edhe pse funksionon, me shembuj vizualë (p.sh. torta për thyesat).');

drop function public._sl(text,int,text,int,text);
