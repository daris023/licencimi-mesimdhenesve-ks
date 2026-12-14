// Funksion i sigurt për krijimin e administratorëve dhe rivendosjen e fjalëkalimit.
// Mund ta thërrasë VETËM super-administratori (kontrollohet në server me JWT + tabelën profiles).
// Fjalëkalimi i përkohshëm që jepet detyron ndryshim në hyrjen e parë (must_change_password).
import { createClient } from "jsr:@supabase/supabase-js@2";

// Vetëm faqet e lejuara mund ta thërrasin nga shfletuesi (mbrojtje shtesë; JWT-ja mbetet kontrolli kryesor).
const ALLOWED = (Deno.env.get("ALLOWED_ORIGINS") ??
  "https://provimimesimdhensit.netlify.app,http://127.0.0.1:4173,http://localhost:5173").split(",").map((s) => s.trim());
const mkJson = (cors: Record<string, string>) => (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

function jwtClaim(token: string, key: string): string | null {
  try {
    const b64 = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const payload = JSON.parse(atob(b64.padEnd(b64.length + ((4 - (b64.length % 4)) % 4), "=")));
    return payload[key] ?? null;
  } catch { return null; }
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validPassword(p: unknown): p is string {
  return typeof p === "string" && p.length >= 12 && p.length <= 72 && /[a-z]/.test(p) && /[A-Z]/.test(p) && /\d/.test(p);
}

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin") ?? "";
  const cors: Record<string, string> = ALLOWED.includes(origin)
    ? { "Access-Control-Allow-Origin": origin, "Vary": "Origin",
        "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
        "Access-Control-Allow-Methods": "POST, OPTIONS" }
    : {};
  const json = mkJson(cors);
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Metodë e palejuar" }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const authHeader = req.headers.get("Authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) return json({ error: "Nuk jeni i kyçur" }, 401);

  // 1) identifiko thirrësin nga JWT-ja e tij
  const userClient = createClient(url, anon, { global: { headers: { Authorization: authHeader } } });
  const { data: u, error: uErr } = await userClient.auth.getUser();
  if (uErr || !u?.user) return json({ error: "Seancë e pavlefshme" }, 401);
  // administratorët duhet të jenë të verifikuar me dy hapa (aal2)
  if (jwtClaim(authHeader.slice(7), "aal") !== "aal2") return json({ error: "Kërkohet verifikim me dy hapa (MFA)" }, 403);

  // 2) kontrollo rolin me çelësin e shërbimit (nuk besohet asgjë nga klienti)
  const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: me } = await admin.from("profiles").select("role,is_active").eq("id", u.user.id).single();
  if (!me || me.role !== "super_admin" || !me.is_active) return json({ error: "Vetëm super-administratori ka leje" }, 403);

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Kërkesë e pavlefshme" }, 400); }

  const action = body?.action;

  if (action === "create") {
    const email = String(body.email ?? "").trim().toLowerCase();
    const fullName = String(body.full_name ?? "").trim().slice(0, 120);
    const role = body.role === "super_admin" ? "super_admin" : "admin";
    if (!EMAIL_RE.test(email)) return json({ error: "Email i pavlefshëm" }, 400);
    if (!fullName) return json({ error: "Emri është i detyrueshëm" }, 400);
    if (!validPassword(body.password)) return json({ error: "Fjalëkalimi: min. 12 karaktere, shkronjë e madhe, e vogël dhe numër" }, 400);

    const { data: created, error } = await admin.auth.admin.createUser({
      email, password: body.password, email_confirm: true, user_metadata: { full_name: fullName },
    });
    if (error || !created.user) return json({ error: error?.message ?? "Krijimi dështoi" }, 400);

    const { error: pErr } = await admin.from("profiles")
      .update({ role, must_change_password: true, full_name: fullName, verification_status: "verified" })
      .eq("id", created.user.id);
    if (pErr) return json({ error: pErr.message }, 500);

    await admin.from("audit_log").insert({ actor_id: u.user.id, action: "ADMIN_CREATED", target: created.user.id, meta: { role, email } });
    return json({ ok: true, id: created.user.id });
  }

  if (action === "reset_password") {
    const target = String(body.user_id ?? "");
    if (!validPassword(body.password)) return json({ error: "Fjalëkalimi: min. 12 karaktere, shkronjë e madhe, e vogël dhe numër" }, 400);
    const { data: t } = await admin.from("profiles").select("id,role").eq("id", target).single();
    if (!t) return json({ error: "Përdoruesi nuk u gjet" }, 404);
    if (t.id === u.user.id) return json({ error: "Ndryshoni fjalëkalimin tuaj nga profili" }, 400);
    const { error } = await admin.auth.admin.updateUserById(target, { password: body.password });
    if (error) return json({ error: error.message }, 400);
    await admin.from("profiles").update({ must_change_password: true }).eq("id", target);
    await admin.from("audit_log").insert({ actor_id: u.user.id, action: "PASSWORD_RESET_BY_ADMIN", target });
    return json({ ok: true });
  }

  return json({ error: "Veprim i panjohur" }, 400);
});
