import { ArrowLeft } from "lucide-react"
import { useId, useState, type FormEvent, type ReactNode } from "react"
import { Link } from "react-router-dom"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Notice } from "@/components/app/bits"
import { LOGO_URL, LOGO_WIDE, MUNICIPALITIES, SITE_NAME, SUBJECT_PROFILES } from "@/config"
import { cleanErr, rpc, strongPw } from "@/lib/api"
import { supabase } from "@/lib/supabase"
import { useAuth } from "@/auth/AuthProvider"

export function AuthFrame({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <Card>
        <CardContent className="space-y-4">
          <div className={LOGO_WIDE ? "rounded-lg border-b-4 border-gold bg-primary px-4 py-3" : "flex items-center gap-3"}>
            <img src={LOGO_URL} alt={SITE_NAME} className={LOGO_WIDE ? "h-11 w-auto" : "size-11 rounded-lg"} />
          </div>
          {!LOGO_WIDE ? null : <p className="text-sm font-semibold text-muted-foreground">{SITE_NAME}</p>}
          {children}
        </CardContent>
      </Card>
    </div>
  )
}

function Field({ label, children }: { label: string; children: (id: string) => ReactNode }) {
  const id = useId()
  return <div className="space-y-1.5"><Label htmlFor={id}>{label}</Label>{children(id)}</div>
}

export function AuthPage() {
  const [mode, setMode] = useState<"login" | "signup" | "forgot" | "sent">("login")
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [sentTo, setSentTo] = useState("")
  const [muni, setMuni] = useState("")
  const [subj, setSubj] = useState("")
  const [consent, setConsent] = useState(false)

  const go = (m: typeof mode) => { setErr(null); setMode(m) }

  async function onLogin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setErr(null); setBusy(true)
    const f = new FormData(e.currentTarget)
    const { error } = await supabase.auth.signInWithPassword({ email: String(f.get("email")).trim(), password: String(f.get("password")) })
    setBusy(false)
    if (error) setErr(cleanErr(error))
  }

  async function onSignup(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setErr(null)
    const f = new FormData(e.currentTarget)
    const pw = String(f.get("password")); const email = String(f.get("email")).trim()
    if (!muni || !subj) return setErr("Zgjidhni komunën dhe profilin e diplomës.")
    if (pw !== String(f.get("password2"))) return setErr("Fjalëkalimet nuk përputhen.")
    if (!strongPw(pw)) return setErr("Fjalëkalimi duhet të ketë min. 10 karaktere, shkronjë të madhe, të vogël dhe numër.")
    if (!consent) return setErr("Duhet të pranoni përpunimin e të dhënave personale.")
    setBusy(true)
    const { data, error } = await supabase.auth.signUp({
      email, password: pw,
      options: { data: { full_name: String(f.get("full_name")).trim(), municipality: muni, subject_profile: subj }, emailRedirectTo: window.location.origin },
    })
    setBusy(false)
    if (error) return setErr(cleanErr(error))
    if (!data.session) { setSentTo(email); setMode("sent") }
  }

  async function onForgot(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setErr(null); setBusy(true)
    const email = String(new FormData(e.currentTarget).get("email")).trim()
    await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin })
    setBusy(false)
    // mesazh i njëjtë pavarësisht nëse emaili ekziston (nuk zbulohen llogaritë)
    setSentTo(""); setMode("sent")
  }

  return (
    <AuthFrame>
      {err && <Notice tone="err">{err}</Notice>}
      {mode === "login" && (
        <>
          <h1 className="text-2xl font-bold">Hyrje</h1>
          <form onSubmit={onLogin} className="space-y-4">
            <Field label="Email">{(id) => <Input id={id} name="email" type="email" required autoComplete="username" />}</Field>
            <Field label="Fjalëkalimi">{(id) => <Input id={id} name="password" type="password" required autoComplete="current-password" />}</Field>
            <Button type="submit" size="lg" className="w-full" disabled={busy}>Hyr</Button>
          </form>
          <p className="text-sm"><button className="text-primary underline" onClick={() => go("forgot")}>Keni harruar fjalëkalimin?</button></p>
          <p className="text-sm text-muted-foreground">
            Kandidat i ri? <button className="text-primary underline" onClick={() => go("signup")}>Regjistrohuni</button> ·{" "}
            <Link className="text-primary underline" to="/verify">Verifiko një certifikatë</Link>
          </p>
        </>
      )}
      {mode === "signup" && (
        <>
          <h1 className="text-2xl font-bold">Regjistrim</h1>
          <p className="text-sm text-muted-foreground">Krijoni llogarinë tuaj si kandidat (mësimdhënës i ri).</p>
          <form onSubmit={onSignup} className="space-y-3">
            <Field label="Emri dhe mbiemri *">{(id) => <Input id={id} name="full_name" required maxLength={120} autoComplete="name" />}</Field>
            <Field label="Email *">{(id) => <Input id={id} name="email" type="email" required autoComplete="email" />}</Field>
            <Field label="Komuna *">{(id) => (
              <Select value={muni} onValueChange={setMuni}>
                <SelectTrigger id={id} className="w-full"><SelectValue placeholder="— zgjidhni —" /></SelectTrigger>
                <SelectContent>{MUNICIPALITIES.map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
              </Select>
              )}</Field>
            <Field label="Profili i diplomës *">{(id) => (
              <Select value={subj} onValueChange={setSubj}>
                <SelectTrigger id={id} className="w-full"><SelectValue placeholder="— zgjidhni —" /></SelectTrigger>
                <SelectContent>{SUBJECT_PROFILES.map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
              </Select>
              )}</Field>
            <Field label="Fjalëkalimi * (min. 10 karaktere, shkronjë e madhe, e vogël dhe numër)">{(id) => <Input id={id} name="password" type="password" required minLength={10} autoComplete="new-password" />}</Field>
            <Field label="Përsërit fjalëkalimin *">{(id) => <Input id={id} name="password2" type="password" required autoComplete="new-password" />}</Field>
            <label className="flex items-start gap-2 text-sm">
              <Checkbox checked={consent} onCheckedChange={(v) => setConsent(v === true)} className="mt-0.5" />
              <span>Pranoj që të dhënat e mia personale përpunohen për qëllim të licencimit, sipas ligjit për mbrojtjen e të dhënave personale.</span>
            </label>
            <Button type="submit" size="lg" className="w-full" disabled={busy}>Krijo llogarinë</Button>
          </form>
          <p className="text-sm text-muted-foreground">Keni llogari? <button className="text-primary underline" onClick={() => go("login")}>Hyni</button></p>
        </>
      )}
      {mode === "forgot" && (
        <>
          <h1 className="text-2xl font-bold">Rivendos fjalëkalimin</h1>
          <p className="text-sm text-muted-foreground">Do t'ju dërgojmë një lidhje në email.</p>
          <form onSubmit={onForgot} className="space-y-4">
            <Field label="Email">{(id) => <Input id={id} name="email" type="email" required />}</Field>
            <Button type="submit" size="lg" className="w-full" disabled={busy}>Dërgo lidhjen</Button>
          </form>
          <p className="text-sm"><button className="text-primary underline" onClick={() => go("login")}><ArrowLeft className="mr-1 inline size-4" />Kthehu te hyrja</button></p>
        </>
      )}
      {mode === "sent" && (
        <>
          <h1 className="text-2xl font-bold">Kontrolloni emailin</h1>
          <Notice tone="ok">
            {sentTo
              ? <>Ju dërguam një lidhje konfirmimi te <b>{sentTo}</b>. Klikoni lidhjen për të aktivizuar llogarinë, pastaj hyni.</>
              : "Nëse ky email ka llogari, do të merrni një lidhje për rivendosje."}
          </Notice>
          <Button onClick={() => go("login")}>Te hyrja</Button>
        </>
      )}
    </AuthFrame>
  )
}

/** Vendosja e fjalëkalimit: pas rivendosjes me email, ose i detyrueshëm për llogari me fjalëkalim të përkohshëm. */
export function SetPasswordPage({ forced }: { forced: boolean }) {
  const { refresh, clearRecovery, signOut } = useAuth()
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setErr(null)
    const f = new FormData(e.currentTarget)
    const p1 = String(f.get("p1"))
    if (p1 !== String(f.get("p2"))) return setErr("Fjalëkalimet nuk përputhen.")
    if (!strongPw(p1)) return setErr("Fjalëkalimi është i dobët (min. 10 karaktere, shkronjë e madhe, e vogël, numër).")
    setBusy(true)
    try {
      const { error } = await supabase.auth.updateUser({ password: p1 })
      if (error) throw error
      await rpc("complete_password_change")
      clearRecovery(); await refresh()
      toast.success("Fjalëkalimi u ndryshua.")
    } catch (x) { setErr(cleanErr(x)) } finally { setBusy(false) }
  }

  return (
    <AuthFrame>
      <h1 className="text-2xl font-bold">{forced ? "Ndryshoni fjalëkalimin e përkohshëm" : "Vendosni fjalëkalim të ri"}</h1>
      {forced && <Notice>Llogaria juaj u krijua me fjalëkalim të përkohshëm. Për siguri, duhet ta ndryshoni tani.</Notice>}
      {err && <Notice tone="err">{err}</Notice>}
      <form onSubmit={onSubmit} className="space-y-4">
        <Field label="Fjalëkalimi i ri (min. 10, shkronjë e madhe, e vogël, numër)">{(id) => <Input id={id} name="p1" type="password" required minLength={10} autoComplete="new-password" />}</Field>
        <Field label="Përsërit">{(id) => <Input id={id} name="p2" type="password" required autoComplete="new-password" />}</Field>
        <Button type="submit" size="lg" className="w-full" disabled={busy}>Ruaj</Button>
      </form>
      <p className="text-sm"><button className="text-primary underline" onClick={() => void signOut()}>Dil</button></p>
    </AuthFrame>
  )
}
