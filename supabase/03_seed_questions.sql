-- 100 pyetje PROVIMI + 30 pyetje USHTRIMI (shembull cilësor). Duhet të rishikohen nga ekspertët e Ministrisë.
-- Përgjigjja e saktë vendoset në pozicion të ndryshëm (sipas hash-it); gjatë provimit renditja përzihet përsëri për çdo kandidat.
create or replace function public._sq(p_topic text, p_pool text, p_body text, p_right text, p_w1 text, p_w2 text, p_w3 text, p_expl text default '') returns void
language plpgsql as $$
declare k int; w text[] := array[p_w1, p_w2, p_w3]; opts text[]; qid uuid;
begin
  k := abs(hashtext(p_body)) % 4;
  opts := w[1:k] || p_right || w[k+1:3];
  insert into public.questions (topic_id, body, options, pool) select id, p_body, to_jsonb(opts), p_pool from public.topics where slug = p_topic returning id into qid;
  insert into public.question_keys (question_id, correct_index, explanation) values (qid, k, p_expl);
end $$;

-- =============== PYETJET E PROVIMIT (100) ===============
-- Pedagogji (14)
select public._sq('ped','exam','Në mësimdhënien e përqendruar te nxënësi, roli kryesor i mësuesit është:','Të udhëheqë dhe të lehtësojë të nxënit','Të diktojë materialin që nxënësit ta mësojnë përmendsh','Të vlerësojë vetëm në fund të vitit','Të shmangë ndërhyrjen në çdo situatë','Mësuesi udhëheq dhe lehtëson; nxënësi është aktiv në proces.');
select public._sq('ped','exam','Cila strategji e menaxhimit të klasës është më efektive afatgjatë?','Rregulla të pakta e të qarta, të krijuara bashkë me nxënësit','Ndëshkimi i menjëhershëm për çdo shkelje','Heshtja e detyruar gjatë gjithë orës','Ndryshimi i vendeve të uljes çdo ditë','Rregullat e përbashkëta dhe parandalimi ulin problemet e sjelljes.');
select public._sq('ped','exam','Rregullat e klasës formulohen më mirë:','Në mënyrë pozitive, si sjellje që pritet','Si listë e gjatë ndalimesh','Vetëm nga drejtori','Vetëm me gojë, pa i shkruar','"Dëgjojmë kur flet dikush" është më efektive se "Mos flisni".');
select public._sq('ped','exam','Kur një nxënës prish rregullin, hapi më i përshtatshëm fillestar është:','Sinjal jo-verbal ose afrim pa e ndërprerë orën','Ta poshtërosh para klasës','Ta dëbosh menjëherë nga klasa','Ta injorosh vazhdimisht','Ndërhyrja e qetë ruan dinjitetin e nxënësit dhe rrjedhën e mësimit.');
select public._sq('ped','exam','Kthimi efektiv i informacionit (feedback) ndaj nxënësit është:','Specifik, në kohë dhe tregon hapin e radhës','I përgjithshëm, si "mirë"','Vetëm numerik','I dhënë vetëm në fund të semestrit','Feedback-u i dobishëm udhëzon përmirësimin.');
select public._sq('ped','exam','Motivimi i brendshëm i nxënësit rritet kur:','Detyrat kanë kuptim dhe nxënësi ndjen autonomi e kompetencë','Çdo detyrë shpërblehet me para','Nxënësi krahasohet vazhdimisht me më të mirin','Detyrat janë gjithmonë shumë të lehta','Autonomia, kompetenca dhe kuptimi ushqejnë motivimin e brendshëm.');
select public._sq('ped','exam','Puna në grupe është më efektive kur:','Çdo anëtar ka rol dhe përgjegjësi individuale','Grupi përbëhet vetëm nga shokë të ngushtë','Një nxënës bën gjithë punën','Mësuesi nuk vëzhgon','Përgjegjësia individuale parandalon "udhëtarët e lirë".');
select public._sq('ped','exam','Cila pyetje kërkon të menduarit e nivelit më të lartë?','Pse mendon se autori e përfundoi kështu historinë dhe çfarë do të bëje ti?','Sa vjeç ishte personazhi kryesor?','Cili është kryeqyteti i shtetit?','Në cilin vit ndodhi ngjarja?','Pyetjet "pse" dhe "çfarë do të bëje" kërkojnë analizë dhe vlerësim.');
select public._sq('ped','exam','Marrëdhënia mësues–prindër duhet të bazohet në:','Respekt të ndërsjellë dhe komunikim të rregullt','Kontakt vetëm kur ka problem','Shmangien e takimeve','Komunikim vetëm përmes nxënësit','Partneriteti përmirëson arritjet dhe mirëqenien e nxënësit.');
select public._sq('ped','exam','Përfshirja e nxënësve në caktimin e rregullave të klasës:','Rrit ndjenjën e përgjegjësisë dhe respektimin e rregullave','Ul gjithmonë autoritetin e mësuesit','Nuk ka asnjë efekt','Është e ndaluar','Rregullat e bashkëpronësuara respektohen më shumë.');
select public._sq('ped','exam','Koha e pritjes (3–5 sekonda) pas shtrimit të pyetjes:','Rrit cilësinë dhe numrin e përgjigjeve','Duhet shmangur gjithmonë','Zvogëlon pjesëmarrjen','Vlen vetëm për klasat e larta','Nxënësve u duhet kohë për të menduar.');
select public._sq('ped','exam','Ndëshkimi fizik i nxënësve në shkollë është:','I papranueshëm dhe në kundërshtim me të drejtat e fëmijës','I lejuar për ruajtjen e disiplinës','I lejuar vetëm për nxënësit e vegjël','Metodë pedagogjike e vlefshme','Dhuna ndaj fëmijës nuk është kurrë metodë edukimi.');
select public._sq('ped','exam','Ndryshimi i aktiviteteve çdo 10–15 minuta në mësim:','Ndihmon, sepse koncentrimi i nxënësve ka kufij','Dëmton gjithmonë të nxënit','Është humbje kohe','Vlen vetëm për të rriturit','Variacioni rimëkëmb vëmendjen.');
select public._sq('ped','exam','Reflektimi i mësuesit pas orës shërben për të:','Analizuar çfarë funksionoi dhe përmirësuar mësimdhënien','Plotësuar dosjen formalisht','Krahasuar veten me kolegët','Gjetur fajtorë për rezultatet','Praktika reflektuese është themeli i zhvillimit profesional.');

-- Didaktikë (14)
select public._sq('did','exam','Cili element është i domosdoshëm në planin e orës mësimore?','Rezultatet e pritura të të nxënit','Lista e nxënësve të munguar','Emri i inspektorit','Buxheti i shkollës','Plani duhet të përcaktojë çfarë do të nxënë nxënësit.');
select public._sq('did','exam','Diferencimi i mësimdhënies nënkupton:','Përshtatjen e detyrave dhe mbështetjes sipas nevojave të nxënësve','Të njëjtat detyra për të gjithë','Ndarjen e nxënësve në klasa sipas notave','Heqjen e detyrave të vështira','Nxënësit kanë ritme dhe nivele të ndryshme.');
select public._sq('did','exam','Rezultatet e të nxënit duhet të jenë:','Të matshme dhe të lidhura me programin','Të përgjithshme dhe të paqarta','Të shkruara vetëm për inspektorin','Të pavarura nga aktivitetet','Vetëm rezultatet e matshme mund të vlerësohen.');
select public._sq('did','exam','Cila folje është më e përshtatshme për një rezultat të matshëm?','Të krahasojë','Të dijë','Të çmojë','Të interesohet','Foljet e matshme tregojnë sjellje të vëzhgueshme.');
select public._sq('did','exam','Struktura klasike e një ore mësimore është:','Hyrje/motivim, zhvillim, konsolidim, përmbyllje','Vetëm ligjërim','Vetëm test','Pa strukturë të caktuar','Struktura ndihmon progresin e të nxënit.');
select public._sq('did','exam','Mësimi me zbulim (inquiry) karakterizohet nga:','Nxënësit shtrojnë pyetje dhe hulumtojnë për të arritur përfundime','Mësuesi jep të gjitha përgjigjet','Memorizimi i fakteve','Mungesa e çdo aktiviteti praktik','Nxënësit ndërtojnë njohurinë vetë.');
select public._sq('did','exam','Taksonomia e Bloom-it renditet nga niveli më i ulët te më i larti si:','Kujtim, kuptim, zbatim, analizë, vlerësim, krijim','Krijim, vlerësim, analizë, zbatim, kuptim, kujtim','Analizë, kujtim, krijim, zbatim, kuptim, vlerësim','Zbatim, kujtim, vlerësim, kuptim, krijim, analizë','Kjo është rendi hierarkik i proceseve njohëse.');
select public._sq('did','exam','Skelëzimi (scaffolding) në mësim do të thotë:','Mbështetje e përkohshme që hiqet gradualisht ndërsa nxënësi bëhet i pavarur','Ndërtimi i ambienteve shkollore','Heqja e menjëhershme e çdo ndihme','Detyra shtesë si ndëshkim','Ideja vjen nga zona e zhvillimit të afërt.');
select public._sq('did','exam','Pse lidhet përmbajtja me përvojën e nxënësve?','Ndihmon ndërtimin e kuptimit dhe mbajtjen mend','Shkurton programin','Eliminon vlerësimin','Zvogëlon nevojën për planifikim','Kuptimi ndërtohet mbi njohuritë ekzistuese.');
select public._sq('did','exam','Mësimdhënia e diferencuar NUK nënkupton:','Uljen e pritshmërive për disa nxënës','Detyra në nivele të ndryshme','Grupe fleksibël','Mënyra të ndryshme për të treguar njohurinë','Pritshmëritë mbeten të larta; ndryshon mbështetja.');
select public._sq('did','exam','Qëllimi i përmbylljes së orës është:','Konsolidimi i kuptimit dhe kontrolli i arritjes së rezultateve','Mbushja e kohës së lirë','Dhënia vetëm e detyrës së shtëpisë','Ndëshkimi i të pa gatshmëve','Përmbyllja lidh rezultatet me ato që u bënë.');
select public._sq('did','exam','Projektet ndërdisiplinore:','Lidhin njohuri nga lëndë të ndryshme me një problem real','Zëvendësojnë plotësisht programin','Janë vetëm për klasat e larta','Nuk mund të vlerësohen','Ofrojnë kontekst autentik për zbatim.');
select public._sq('did','exam','Shembujt konkretë para koncepteve abstrakte janë veçanërisht të rëndësishëm:','Në moshat e vogla (faza e operacioneve konkrete)','Vetëm te të rriturit','Asnjëherë','Vetëm në matematikën e lartë','Fëmijët e vegjël mendojnë më mirë me objekte konkrete.');
select public._sq('did','exam','Cili është shembull i mësimit aktiv?','Nxënësit zgjidhin problem në çifte dhe shpjegojnë zgjidhjen','Nxënësit kopjojnë nga dërrasa pa ndërprerje','Mësuesi lexon tekstin njëzëri gjatë gjithë orës','Nxënësit dëgjojnë pa folur 45 minuta','Aktivizimi përfshin mendim dhe veprim të nxënësit.');

-- Vlerësim (12)
select public._sq('vle','exam','Vlerësimi formues kryhet:','Gjatë procesit të mësimit, për ta udhëzuar','Vetëm në fund të vitit','Vetëm nga inspektori','Pa kthim informacioni','Qëllimi është përmirësimi i mësimit gjatë rrugës.');
select public._sq('vle','exam','Cili është shembull i vlerësimit përmbledhës?','Testi në fund të njësisë mësimore','Pyetjet gojore gjatë orës','Vëzhgimi i punës në grup','Komenti në fletore gjatë ushtrimit','Vlerësimi përmbledhës jep përfundim për arritjen.');
select public._sq('vle','exam','Vlefshmëria e një testi nënkupton që testi:','Mat atë që synohet të matë','Jep gjithmonë të njëjtin rezultat','Është i shkurtër','Ka vetëm pyetje të lehta','Vlefshmëria lidhet me përputhjen me qëllimin.');
select public._sq('vle','exam','Besueshmëria e vlerësimit nënkupton:','Rezultati është i qëndrueshëm edhe kur vlerësohet nga tjetër ose në kohë tjetër','Pyetjet janë të vështira','Testi mat gjithçka','Testi zgjat shumë','Besueshmëria është qëndrueshmëria e matjes.');
select public._sq('vle','exam','Rubrika e vlerësimit shërben për të:','Përcaktuar kriteret dhe nivelet e arritjes paraprakisht','Fshehur kriteret','Zëvendësuar mësimin','Ulur notat','Rubrika e bën vlerësimin transparent dhe të drejtë.');
select public._sq('vle','exam','Vlerësimi i bazuar në kritere e krahason nxënësin me:','Standardet e përcaktuara','Shokët e klasës','Notat e vitit të kaluar','Mësuesin','Krahasimi bëhet me standardin, jo me njëri-tjetrin.');
select public._sq('vle','exam','Vetëvlerësimi i nxënësit:','Zhvillon aftësitë metakognitive dhe përgjegjësinë','Zëvendëson vlerësimin e mësuesit','Nuk ka vlerë','Është i ndaluar','Nxënësi mëson të gjykojë punën e vet.');
select public._sq('vle','exam','Cila pyetje mat më mirë të menduarit analitik?','Krahaso dy shkaqe të ngjarjes dhe argumento cili ishte më i rëndësishëm','Shkruaj datën e ngjarjes','Plotëso fjalën që mungon','Rendit emrat alfabetikisht','Krahasimi dhe argumentimi kërkojnë analizë.');
select public._sq('vle','exam','Nota duhet të bazohet në:','Evidenca të përsëritura të arritjeve sipas kritereve','Vetëm sjelljen e nxënësit','Simpatinë personale','Statusin e prindërve','Vlerësimi i drejtë bazohet në arritje të provuara.');
select public._sq('vle','exam','Vlerësimi diagnostikues kryhet:','Në fillim, për të njohur nivelin paraprak të nxënësve','Në fund të vitit','Vetëm për ata që dështojnë','Asnjëherë','Ndihmon planifikimin e mësimit.');
select public._sq('vle','exam','Sa i përket konfidencialitetit të notave:','Rezultatet individuale nuk shpallen publikisht në mënyrë që poshtëron nxënësin','Notat e të gjithëve shpallen para klasës','Prindërit e tjerë i shohin notat','Notat publikohen në rrjete sociale','Të dhënat e nxënësve janë të mbrojtura.');
select public._sq('vle','exam','Pse duhet që kriteret e vlerësimit të jenë transparente?','Që nxënësit të dinë çfarë pritet dhe si do të vlerësohen','Që notat të rriten','Që mësuesi të punojë më pak','Nuk duhet të jenë transparente','Transparenca rrit drejtësinë dhe të nxënit.');

-- Psikologji (12)
select public._sq('psi','exam','Mësimdhënia duhet përshtatur me:','Nivelin e zhvillimit të nxënësve','Preferencat e mësuesit vetëm','Gjatësinë e orës vetëm','Madhësinë e dritareve','Të menduarit e fëmijës ndryshon me moshën.');
select public._sq('psi','exam','Faza e operacioneve konkrete sipas Piaget-it zakonisht përfshin moshën:','7–11 vjeç','0–2 vjeç','2–7 vjeç','14–18 vjeç','Në këtë fazë fëmija mendon logjikisht mbi objekte konkrete.');
select public._sq('psi','exam','Zona e zhvillimit të afërt (Vigotski) është:','Ajo që nxënësi e arrin me ndihmë, por ende jo vetë','Ajo që nxënësi e di plotësisht','Ajo që është tepër e vështirë për të','Ajo ku nxënësi pushon','Mësimi më efektiv vepron në këtë zonë.');
select public._sq('psi','exam','Egocentrizmi në fazën paraoperacionale do të thotë që fëmija:','E ka të vështirë të shohë situatën nga këndvështrimi i tjetrit','Është egoist me dashje','Nuk flet','Ka inteligjencë të ulët','Është karakteristikë e zhvillimit, jo e karakterit.');
select public._sq('psi','exam','Sipas Erikson-it, në moshën shkollore fillore sfida kryesore është:','Ndjenja e kompetencës kundrejt inferioritetit','Besimi kundrejt mosbesimit','Intimiteti kundrejt izolimit','Identiteti kundrejt konfuzionit të roleve','Në këtë moshë fëmija mëson të ndihet i aftë.');
select public._sq('psi','exam','Përforcimi pozitiv:','Rrit gjasat që sjellja e dëshiruar të përsëritet','Ul gjithmonë sjelljen','Është ndëshkim','Nuk ka efekt','Shpërblimi pas sjelljes së mirë e forcon atë.');
select public._sq('psi','exam','Nxënësit kanë preferenca të ndryshme të të nxënit, prandaj është e dobishme që mësuesi:','Përdorë mënyra të larmishme paraqitjeje të përmbajtjes','Përdorë vetëm një mënyrë','Injorojë preferencat','Mësojë vetëm me paraqitje vizuale','Larmia ndihmon të gjithë nxënësit.');
select public._sq('psi','exam','Ankthi ndaj testeve mund të zvogëlohet me:','Përgatitje, ambient të qetë dhe strategji relaksimi','Ndëshkim','Injorim','Rritjen e presionit','Mbështetja ul ankthin.');
select public._sq('psi','exam','Bullizmi është:','Sjellje agresive e përsëritur me pabarazi fuqie, që kërkon ndërhyrje të shkollës','Një përplasje e rastësishme','Gjithmonë fizik','Normale për moshën','Bullizmi dëmton dhe nuk duhet toleruar.');
select public._sq('psi','exam','Metakognicioni është:','Të menduarit për mënyrën si mendojmë dhe mësojmë','Kujtesa afatshkurtër','Frika nga shkolla','Aftësia fizike','Shërben për vetërregullim të mësimit.');
select public._sq('psi','exam','Shenjat e mundshme të abuzimit ndaj fëmijës kërkojnë:','Njoftim sipas procedurës te personat dhe organet kompetente','Heshtje','Konfrontim të drejtpërdrejtë me familjen','Pritje deri në fund të vitit','Mësuesi nuk heshtë kur fëmija është në rrezik.');
select public._sq('psi','exam','Adoleshenca karakterizohet nga:','Kërkimi i identitetit dhe rritja e rëndësisë së bashkëmoshatarëve','Mungesa e ndryshimeve emocionale','Varësia e plotë nga prindërit','Mungesa e të menduarit abstrakt','Identiteti është detyra qendrore e kësaj moshe.');

-- Legjislacion dhe etikë (12)
select public._sq('leg','exam','Profesionet e rregulluara kërkojnë:','Diplomë dhe licencë për ushtrim','Vetëm përvojë','Asnjë kusht','Vetëm leje nga komuna','Diploma është parakusht; hyrja kërkon licencim.');
select public._sq('leg','exam','Sipas rrjedhës së propozuar, pas kalimit të provimit shtetëror fitohet:','Licenca e përkohshme','Licenca 5-vjeçare menjëherë','Diploma e magjistraturës','Emërimi i përhershëm','Pas vitit të praktikës vjen licenca e karrierës.');
select public._sq('leg','exam','Viti i praktikës zhvillohet:','Nën mbikëqyrjen e një mentori, me vlerësim','Pa asnjë mbikëqyrje','Vetëm teorikisht','Pa vlerësim','Mentorimi është thelbësor për mësuesin e ri.');
select public._sq('leg','exam','Në modelin e propozuar, licenca e karrierës ka vlefshmëri:','5 vjet','1 vit','10 vjet','Përjetë','Pas 5 vjetësh kërkohet rilicencim.');
select public._sq('leg','exam','Konfidencialiteti i të dhënave të nxënësve nënkupton që mësuesi:','Nuk i zbulon pa bazë ligjore ose pëlqim','Mund t''i publikojë në rrjete sociale','I jep kujtdo që pyet','Nuk ka detyrim','Të dhënat personale mbrohen me ligj.');
select public._sq('leg','exam','Konventa për të Drejtat e Fëmijës garanton, ndër të tjera:','Të drejtën për arsim dhe mbrojtje nga dhuna','Vetëm të drejtën për lojë','Asgjë lidhur me shkollën','Vetëm të drejtat e të rriturve','Është themeli i të drejtave të fëmijës në arsim.');
select public._sq('leg','exam','Diskriminimi në klasë:','Është i papranueshëm; të gjithë nxënësit trajtohen barabartë','Lejohet për disiplinë','Lejohet ndaj fëmijëve të rinj','Varet nga vendimi i mësuesit','Barazia është parim themelor.');
select public._sq('leg','exam','Pranimi i dhuratave nga prindërit që mund të ndikojnë vlerësimin është:','Konflikt interesi dhe shkelje e etikës','Praktikë e mirë','E domosdoshme','E detyrueshme','Vlerësimi duhet të jetë i pavarur.');
select public._sq('leg','exam','Nëse mësuesi dyshon se një fëmijë është në rrezik, ai duhet:','Të njoftojë menjëherë sipas procedurës drejtorin dhe organet kompetente','Të presë të shohë çfarë ndodh','Ta tregojë vetëm te kolegët','Ta injorojë','Mbrojtja e fëmijës është detyrë.');
select public._sq('leg','exam','Konflikti i interesit është:','Situatë ku interesi personal mund të ndikojë vendimin profesional','Mosmarrëveshje me një koleg','Mungesa e mjeteve mësimore','Paga e ulët','Duhet shmangur ose deklaruar.');
select public._sq('leg','exam','Sjellja e mësuesit jashtë shkollës, përfshirë online:','Ndikon në respektin dhe besimin profesional','Nuk ka asnjë lidhje me profesionin','Vlen vetëm brenda klasës','Vlen vetëm në orët zyrtare','Mësuesi është model edhe jashtë klasës.');
select public._sq('leg','exam','Mbrojtja e të dhënave personale kërkon që:','Të dhënat të mblidhen vetëm sa duhet dhe të ruhen me siguri','Të mblidhen pa kufi','Të ndahen lirisht','Të ruhen pa mbrojtje','Minimizimi dhe siguria janë parime themelore.');

-- Arsim gjithëpërfshirës (10)
select public._sq('inc','exam','Gjithëpërfshirja kërkon që:','Shkolla të përshtatet me nevojat e fëmijës','Fëmija të përshtatet pa mbështetje','Fëmijët me nevoja të veçanta të ndahen në klasa të veçanta','Nevojat të injorohen','Shkolla ndryshon, jo fëmija.');
select public._sq('inc','exam','Plani Individual i Arsimimit (PIA) është:','Plan i përshtatur për një nxënës me nevoja të veçanta','Plani vjetor i shkollës','Lista e anëtarëve të këshillit','Raport financiar','PIA përcakton objektiva dhe mbështetje për nxënësin.');
select public._sq('inc','exam','Cili është shembull i teknologjisë ndihmëse?','Lexuesi i ekranit për nxënës me shikim të dobët','Fletorja e zakonshme','Tabela e vjetër','Kënga e orës','Teknologjia ndihmëse heq pengesat e qasjes.');
select public._sq('inc','exam','Marrëdhënia mes mësuesit të klasës dhe asistentit:','Bashkëpunojnë në planifikim dhe zbatim','Asistenti zëvendëson mësuesin','Nuk komunikojnë','Vetëm mësuesi vendos pa e dëgjuar asistentin','Bashkëpunimi përmirëson mbështetjen.');
select public._sq('inc','exam','Pritshmëritë ndaj nxënësve me nevoja të veçanta duhet të jenë:','Të larta dhe realiste, me mbështetje të përshtatshme','Shumë të ulëta','Zero','Identike, pa mbështetje','Pritshmëritë e larta rrisin arritjet.');
select public._sq('inc','exam','Dizajni Universal i Mësimit (UDL) ofron:','Mënyra të shumëfishta të paraqitjes, shprehjes dhe angazhimit','Vetëm një mënyrë mësimi','Vetëm pajisje shtesë','Mësim vetëm për të talentuarit','Synon të përfshijë të gjithë që në planifikim.');
select public._sq('inc','exam','Nxënësit e talentuar kanë nevojë për:','Sfida shtesë dhe pasurim','Asnjë mbështetje','Ulje të detyrave','Punë vetëm në mënyrë të izoluar','Edhe ata kanë nevoja të veçanta mësimore.');
select public._sq('inc','exam','Kur dyshon për vështirësi të të nxënit te një nxënës, hapi i parë është:','Të vëzhgosh, dokumentosh dhe konsultohesh me psikologun/pedagogun dhe prindërit','Ta etiketosh','Ta injorosh','Ta ndëshkosh','Vlerësimi profesional paraprin ndërhyrjes.');
select public._sq('inc','exam','Në klasë me nxënës nga gjuhë të ndryshme amtare, mësuesi:','Ofron mbështetje gjuhësore dhe respekton gjuhën amtare','Ndalon gjuhën amtare','Injoron vështirësitë','Përqesh theksin','Respekti dhe mbështetja ndihmojnë integrimin.');
select public._sq('inc','exam','Bullizmi ndaj nxënësit me aftësi të kufizuara kërkon:','Ndërhyrje të menjëhershme dhe programe ndërgjegjësimi','Injorim, si çështje pa rëndësi','Të pritet të kalojë vetvetiu','Zgjidhje vetëm nga familja','Shkolla ka detyrim ta mbrojë çdo nxënës.');

-- TIK (6)
select public._sq('tik','exam','Teknologjia përdoret në mësim kur:','Ka qëllim pedagogjik të qartë','Gjithmonë, pa arsye','Asnjëherë','Vetëm si shpërblim','Mjeti duhet të shërbejë rezultatit të të nxënit.');
select public._sq('tik','exam','Para përdorimit të një platforme me të dhëna të nxënësve, mësuesi:','Kontrollon politikën e privatësisë dhe merr pëlqim ku kërkohet','Ngarkon lirisht të dhënat','Përdor një fjalëkalim të përbashkët','Publikon emrat e nxënësve','Mbrojtja e të dhënave është detyrim.');
select public._sq('tik','exam','Cili fjalëkalim është më i sigurt?','I gjatë, i veçantë dhe pa të dhëna personale','Emri dhe data e lindjes','123456','I njëjti për të gjitha llogaritë','Fjalëkalimet e gjata dhe unike kufizojnë rrezikun.');
select public._sq('tik','exam','Gjatë vlerësimit të burimeve online, nxënësit duhet të mësojnë të:','Kontrollojnë autorin, datën dhe burime të tjera','Besojnë çdo gjë të gjetur','Përdorin vetëm rezultatin e parë','Përdorin vetëm video','Mendimi kritik ndaj informacionit është kompetencë themelore.');
select public._sq('tik','exam','Phishing është:','Mashtrim përmes mesazhi që duket i besueshëm për të marrë të dhëna; lidhjet e dyshimta nuk hapen','Lloj peshkimi','Program për vizatim','Lojë online','Mos jep të dhëna përmes lidhjeve të dyshimta.');
select public._sq('tik','exam','Barazia e qasjes në mësimin online kërkon që mësuesi:','Mos supozojë se çdo nxënës ka pajisje dhe internet në shtëpi','Supozojë se të gjithë kanë qasje','Përdorë vetëm platforma me pagesë','Injorojë nxënësit pa pajisje','Qasja e pabarabartë thellon pabarazitë.');

-- Gjuha shqipe (10)
select public._sq('gjs','exam','Në fjalinë "Nxënësit lexojnë me kujdes", folja është:','lexojnë','Nxënësit','me','kujdes','Folja tregon veprimin.');
select public._sq('gjs','exam','Cila nga këto fjalë është ndajfolje?','shpejt','shtëpi','libër','nxënës','Ndajfolja tregon mënyrën, kohën ose vendin e veprimit.');
select public._sq('gjs','exam','Pikëpyetja vendoset:','Në fund të fjalisë pyetëse','Në fillim të fjalisë','Pas çdo fjale','Asnjëherë','Pikëpyetja mbyll fjalinë pyetëse.');
select public._sq('gjs','exam','Emrat e përveçëm shkruhen:','Me shkronjë të madhe në fillim','Me shkronjë të vogël','Plotësisht me shkronja të mëdha','Pa rregull','Rregull themelor i drejtshkrimit.');
select public._sq('gjs','exam','Cili grup përmban vetëm shkronja dyshe të alfabetit shqip?','dh, gj, ll, nj','a, e, i, o','b, d, f, g','k, l, m, n','Alfabeti shqip ka 9 shkronja dyshe: dh, gj, ll, nj, rr, sh, th, xh, zh.');
select public._sq('gjs','exam','Cila fjali është e përbërë?','Kur mbaroi shiu, fëmijët dolën të luanin.','Fëmijët luajtën.','Dielli lind.','Shkolla është e re.','Fjalia e përbërë ka më shumë se një folje të vetvetishme në pjesë të lidhura.');
select public._sq('gjs','exam','Antonimi i fjalës "i lartë" është:','i ulët','i gjatë','i madh','i hollë','Antonimet kanë kuptim të kundërt.');
select public._sq('gjs','exam','Në togfjalëshin "shtëpi e bukur", pjesa që tregon cilësi është:','e bukur','shtëpi','e','shtëpi e','Mbiemri tregon cilësinë.');
select public._sq('gjs','exam','Presja përdoret, ndër të tjera, për:','Ndarjen e fjalëve në numërim','Mbylljen e çdo fjalie','Fillimin e paragrafit','Pyetje','Presja ndan elementet e njëjta në rresht.');
select public._sq('gjs','exam','Leximi me zë të lartë në klasë zhvillon:','Rrjedhshmërinë dhe shqiptimin','Vetëm kohë të humbur','Asgjë të vlefshme','Vetëm kujtesën e mësuesit','Është praktikë e dobishme e leximit.');

-- Matematikë (10)
select public._sq('mat','exam','Sa është 1/2 + 1/3?','5/6','2/5','1/6','2/6','Emërues i përbashkët 6: 3/6 + 2/6 = 5/6.');
select public._sq('mat','exam','Sa është 3/4 − 1/4?','1/2','1/4','3/16','2/3','Emërues i njëjtë: 3−1 = 2, pra 2/4 = 1/2.');
select public._sq('mat','exam','Sa është 20% e 150?','30','20','15','300','150 × 20 / 100 = 30.');
select public._sq('mat','exam','Sa është 2/3 × 3/4?','1/2','5/7','1/4','9/8','Numërues me numërues, emërues me emërues: 6/12 = 1/2.');
select public._sq('mat','exam','Sa është 1/2 : 1/4?','2','1/8','1','4','Pjesëtimi me thyesë është shumëzim me të anasjellën: 1/2 × 4 = 2.');
select public._sq('mat','exam','Nëse 3 libra kushtojnë 12 €, sa kushtojnë 5 libra?','20 €','15 €','18 €','25 €','Një libër kushton 4 €; 5 × 4 = 20 €.');
select public._sq('mat','exam','Perimetri i një katrori me brinjë 6 cm është:','24 cm','12 cm','36 cm','18 cm','4 × 6 = 24 cm.');
select public._sq('mat','exam','Sipërfaqja e një drejtkëndëshi me brinjë 8 cm dhe 5 cm është:','40 cm²','26 cm²','13 cm²','80 cm²','8 × 5 = 40 cm².');
select public._sq('mat','exam','Numri dhjetor 0,25 si thyesë është:','1/4','1/25','2/5','1/2','0,25 = 25/100 = 1/4.');
select public._sq('mat','exam','Mesatarja aritmetike e numrave 4, 6, 8 dhe 10 është:','7','6','8','28','(4+6+8+10)/4 = 28/4 = 7.');

-- =============== PYETJET E USHTRIMIT (30) ===============
select public._sq('ped','practice','Cili është qëllimi kryesor i një rutine të qartë në fillim të orës?','Të krijojë parashikueshmëri dhe të kursejë kohë mësimore','Të zgjasë orën','Të testojë nxënësit','Të ndëshkojë vonesat','Rutinat zvogëlojnë humbjen e kohës.');
select public._sq('ped','practice','Lavdërimi më efektiv është:','Specifik për sjelljen ose përpjekjen','I përgjithshëm, pa arsye','I lidhur vetëm me notat','Gjithmonë publik për të krahasuar me të tjerët','Lavdërimi specifik e forcon sjelljen e dëshiruar.');
select public._sq('ped','practice','Kur klasa është e zhurmshme, mësuesi së pari:','Përdor sinjal të përbashkët dhe pret qetësinë pa bërtitur','Bërtet më fort','Jep test të papritur','Largohet nga klasa','Sinjalet e qeta ruajnë autoritetin pa tension.');
select public._sq('ped','practice','Mësimdhënia reflektuese nënkupton:','Analizën e vazhdueshme të praktikës vetjake për ta përmirësuar','Përdorimin e pasqyrave','Kopjimin e kolegëve','Vlerësimin vetëm nga inspektori','Mësuesi mëson nga përvoja e vet.');
select public._sq('did','practice','Pyetja hapëse e lidhur me përvojën e nxënësve shërben për:','Aktivizimin e njohurive paraprake','Zëvendësimin e planit','Vlerësimin përfundimtar','Kontrollin e mungesave','Njohuritë paraprake janë baza e njohurive të reja.');
select public._sq('did','practice','Grupet fleksibël janë:','Grupe që ndryshojnë sipas qëllimit dhe nevojës','Grupe të përhershme sipas notave','Grupe vetëm për lojë','Grupe pa mësues','Fleksibiliteti shmang etiketimin.');
select public._sq('did','practice','Mjeti didaktik zgjidhet:','Sipas rezultatit të të nxënit','Sipas çmimit','Sipas modës','Rastësisht','Rezultati përcakton mjetin, jo e kundërta.');
select public._sq('did','practice','Detyra e shtëpisë është më e dobishme kur:','Është e qartë, e lidhur me mësimin dhe merr feedback','Është shumë e gjatë','Nuk kontrollohet','Jepet si ndëshkim','Detyra duhet të forcojë të nxënit.');
select public._sq('vle','practice','Testi me zgjedhje të shumëfishtë është më i përshtatshëm për:','Matjen e shpejtë të njohurive dhe kuptimit mbi shumë përmbajtje','Matjen e kreativitetit','Vlerësimin e shkrimit të gjatë','Vëzhgimin e sjelljes','Është efikas për mbulim të gjerë.');
select public._sq('vle','practice','Portofoli i nxënësit është:','Koleksion punimesh që tregon progresin me kohë','Çantë shkollore','Dosje financiare','Listë e mungesave','Portofoli dëshmon zhvillimin.');
select public._sq('vle','practice','Vlerësimi nga bashkëmoshatarët (peer) kërkon:','Kritere të qarta dhe udhëzim si të jepet feedback','Asnjë udhëzim','Notën e shokut si përfundimtare','Mungesën e mësuesit','Pa kritere, vlerësimi nga shokët nuk është i besueshëm.');
select public._sq('vle','practice','Shpërndarja e notave në një klasë mund të shërbejë për:','Rishikimin e mësimit dhe të vështirësisë së testit','Vetëm krahasim me klasat e tjera','Publikim para prindërve','Asgjë','Të dhënat e testit ndihmojnë përmirësimin e mësimdhënies.');
select public._sq('psi','practice','Sipas Piaget-it, një fëmijë 5-vjeçar është në fazën:','Paraoperacionale','Sensomotore','Operacione formale','Operacione konkrete','2–7 vjeç është faza paraoperacionale.');
select public._sq('psi','practice','Mësimi përmes vëzhgimit dhe imitimit të modelit sipas Bandura-s quhet:','Mësim social (vëzhgues)','Kushtëzim klasik','Mësim me zbulim','Mësim pasiv','Bandura theksoi rolin e modelit.');
select public._sq('psi','practice','Sipas hierarkisë së Maslow-it, nxënësi me nevoja bazë të paplotësuara (ushqim, siguri):','E ka të vështirë të mësojë','Mëson më mirë','Nuk ndikohet fare','Mëson vetëm matematikë','Nevojat bazë paraprijnë nevojat e të nxënit.');
select public._sq('psi','practice','Mendësia e rritjes (growth mindset) është besimi se:','Aftësitë mund të zhvillohen me përpjekje dhe strategji','Aftësitë janë të lindura dhe të pandryshueshme','Notat nuk ndryshojnë kurrë','Përpjekja nuk ka rëndësi','Mendësia e rritjes nxit këmbënguljen.');
select public._sq('leg','practice','Cili është shembull i shkeljes së konfidencialitetit?','Publikimi i notave të një nxënësi në grupin e prindërve','Takimi privat me prindin','Raporti te drejtori','Regjistrimi i notës në sistem','Të dhënat individuale nuk ndahen me palë të treta.');
select public._sq('leg','practice','Mësuesi që vëren shenja dhune ndaj fëmijës duhet:','Të njoftojë sipas procedurës drejtorin dhe organet kompetente','Të presë','Të injorojë','Ta konfrontojë vetë familjen','Mbrojtja e fëmijës është prioritet.');
select public._sq('leg','practice','Pas vitit të praktikës të përfunduar me ssukses, sipas modelit të propozuar, fitohet:','Licenca e karrierës','Diploma universitare','Licenca e përkohshme','Titulli i drejtorit','Licenca e karrierës është 5-vjeçare.');
select public._sq('leg','practice','Trajtimi i duhur i të dhënave personale të nxënësve është:','Qasje vetëm për ata që e kanë nevojë dhe ruajtje e sigurt','Ndarje në grupe të hapura','Lënie në tavolinë','Postim në tabelë','Qasja e kufizuar mbron privatësinë.');
select public._sq('inc','practice','Skela të përkohshme për nxënës me vështirësi mund të jenë:','Udhëzime hap pas hapi dhe shembuj të zgjidhur','Heqja e detyrës','Ndëshkimi','Largimi nga klasa','Mbështetja ndihmon, pastaj hiqet gradualisht.');
select public._sq('inc','practice','Një klasë gjithëpërfshirëse e vlerëson diversitetin si:','Pasuri për të gjithë','Problem','Pengesë','Detyrim formal','Diversiteti pasuron mësimin.');
select public._sq('inc','practice','Nxënësi me vështirësi në lexim mund të mbështetet me:','Tekste të përshtatura, kohë shtesë dhe lexim të udhëhequr','Heqje nga lënda','Qortim','Vetëm teste','Mbështetja e synuar rrit arritjet.');
select public._sq('gjs','practice','Cila fjali përmban nënrenditje?','Mësuesi tha se testi do të mbahet nesër.','Shkoi.','Libri është i ri.','Dita është e bukur.','Pjesa "se testi do të mbahet nesër" varet nga folja kryesore.');
select public._sq('gjs','practice','Shenja e pikësimit për citim të drejtpërdrejtë është:','Thonjëzat','Pika','Pikëpyetja','Presja','Thonjëzat mbyllin fjalët e cituara.');
select public._sq('gjs','practice','Shumësi i pashquar i fjalës "libër" është:','libra','librë','libërë','libri','Shumësi i pashquar: libra.');
select public._sq('mat','practice','Sa është 2/5 + 1/5?','3/5','3/10','2/10','1/5','Emërues i njëjtë: mblidhen numëruesit.');
select public._sq('mat','practice','Sa është 10% e 250?','25','10','50','2,5','250 × 10 / 100 = 25.');
select public._sq('mat','practice','Perimetri i një drejtkëndëshi me brinjë 7 cm dhe 3 cm është:','20 cm','21 cm','10 cm','42 cm','2 × (7+3) = 20 cm.');
select public._sq('mat','practice','Në ekuacionin x + 7 = 15, x është:','8','22','7','9','x = 15 − 7 = 8.');

drop function public._sq(text,text,text,text,text,text,text,text);
