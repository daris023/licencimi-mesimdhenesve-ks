// Vlera publike (nuk janë sekrete). Çelësi "publishable" është projektuar për shfletuesin; siguria mbahet nga RLS në bazë.
// MOS vendosni asnjëherë çelësin "service_role" këtu.
export const SUPABASE_URL = "https://kscnzhsannpcpljexwwl.supabase.co"
export const SUPABASE_KEY = "sb_publishable_0O2q4TIYcq4sZ1RWbbcD-g_ihDpSqH_"
export const SITE_NAME = "Platforma e Licencimit të Mësimdhënësve"
// Logo: zëvendësojeni me skedarin zyrtar që jep Ministria (vendoseni te public/).
export const LOGO_URL = "/logo-zyrtar.png"
export const LOGO_WIDE = true

export const MUNICIPALITIES = ["Deçan", "Dragash", "Ferizaj", "Fushë Kosovë", "Gjakovë", "Gjilan", "Gllogoc", "Graçanicë", "Hani i Elezit", "Istog", "Junik", "Kaçanik", "Kamenicë", "Klinë", "Kllokot", "Leposaviq", "Lipjan", "Malishevë", "Mamushë", "Mitrovicë", "Mitrovicë e Veriut", "Novobërdë", "Obiliq", "Partesh", "Pejë", "Podujevë", "Prishtinë", "Prizren", "Rahovec", "Ranillug", "Shtërpcë", "Shtime", "Skënderaj", "Suharekë", "Viti", "Vushtrri", "Zubin Potok", "Zveçan"]
export const SUBJECT_PROFILES = ["Arsim parashkollor", "Arsim fillor (klasat 1–5)", "Gjuhë shqipe dhe letërsi", "Matematikë", "Fizikë", "Kimi", "Biologji", "Histori", "Gjeografi", "Gjuhë angleze", "Gjuhë gjermane", "Informatikë", "Arsim fizik", "Art figurativ", "Muzikë", "Pedagogji / Psikologji", "Tjetër"]

export const REQUIRE_ADMIN_MFA = true // administratorët duhet të kenë autentikim me dy hapa
