import { useState, type FormEvent } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ErrorBox, Notice, PageHeader, PageLoading, Tag, useAsync } from "@/components/app/bits"
import { useAuth } from "@/auth/AuthProvider"
import { LOGO_URL, LOGO_WIDE, MUNICIPALITIES, SUBJECT_PROFILES } from "@/config"
import { cleanErr, fmtDate, q, rpc, strongPw } from "@/lib/api"
import { supabase } from "@/lib/supabase"
import type { Certificate } from "@/lib/types"

export function CertsPage() {
  const { profile } = useAuth()
  const { data: certs, loading, error, reload } = useAsync(
    () => q<Certificate[]>(supabase.from("certificates").select("*").eq("user_id", profile!.id).order("issued_at", { ascending: false })),
    [profile!.id],
  )
  if (loading) return <PageLoading />
  if (error || !certs) return <ErrorBox error={error ?? "Gabim"} onRetry={reload} />
  if (!certs.length) return (
    <>
      <PageHeader title="Certifikatat" />
      <Card><CardContent>Nuk keni ende certifikatë. Certifikata lëshohet automatikisht pas kalimit të provimit shtetëror.</CardContent></Card>
    </>
  )
  return (
    <>
      <PageHeader title="Certifikata" actions={<Button className="print:hidden" onClick={() => window.print()}>Shtyp / Ruaj PDF</Button>} />
      {certs.map((c) => (
        <div key={c.id} className="relative mx-auto mb-8 max-w-3xl border-2 border-primary bg-white px-6 py-10 text-center sm:p-12 shadow-[0_0_0_8px_var(--gold)] outline-[6px] outline-white print:shadow-none">
          <div className="pointer-events-none absolute inset-3.5 border border-gold" />
          <div className={LOGO_WIDE ? "mx-auto mb-4 inline-flex rounded-lg border-b-4 border-gold bg-primary px-6 py-3" : "mx-auto mb-4 flex size-20 items-center justify-center rounded-full border-4 border-double border-gold"}>
            <img src={LOGO_URL} alt="" className={LOGO_WIDE ? "h-12 w-auto" : "size-12 rounded-lg"} />
          </div>
          <div className="text-sm text-muted-foreground">Provimi Shtetëror për Mësimdhënës</div>
          <h1 className="my-3 text-2xl tracking-[0.08em] text-primary sm:text-4xl sm:tracking-[0.14em]">CERTIFIKATË</h1>
          {c.revoked && <Notice tone="err">Kjo certifikatë është shfuqizuar.</Notice>}
          <p>I jepet</p>
          <div className="mx-auto my-3 inline-block border-b border-gold px-7 pb-1.5 font-heading text-3xl">{profile!.full_name}</div>
          <p>për kalimin e suksesshëm të provimit më <b>{fmtDate(c.issued_at)}</b></p>
          {c.subject && <p className="mt-2 text-lg">Tema e provimit: <b>{c.subject}</b></p>}
          <p className="mt-4 text-sm">Kodi i verifikimit:</p>
          <div className="inline-block rounded-md bg-secondary px-4 py-1.5 font-mono font-bold tracking-wider text-primary">{c.code}</div>
          <p className="mt-4 text-xs break-all text-muted-foreground">Verifikoni autenticitetin te:<br />{`${window.location.origin}/verify?code=${c.code}`}</p>
        </div>
      ))}
    </>
  )
}

export function ProfilePage() {
  const { profile: me, refresh } = useAuth()
  const [busy, setBusy] = useState(false)
  const [muni, setMuni] = useState(me?.municipality ?? "")
  const [subj, setSubj] = useState(me?.subject_profile ?? "")
  if (!me) return null
  const isT = me.role === "teacher"
  const vs = { pending: ["warn", "Në pritje"], verified: ["ok", "I verifikuar"], rejected: ["bad", "I refuzuar"] }[me.verification_status] as ["warn" | "ok" | "bad", string]

  async function saveProfile(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true)
    const f = new FormData(e.currentTarget)
    try {
      await rpc("update_my_profile", { p_full_name: f.get("full_name"), p_phone: f.get("phone"), p_municipality: muni, p_subject: subj, p_personal_number: f.get("personal_number") })
      await refresh(); toast.success("Profili u ruajt.")
    } catch (x) { toast.error(cleanErr(x)) } finally { setBusy(false) }
  }

  async function uploadDiploma(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const file = (e.currentTarget.elements.namedItem("diploma") as HTMLInputElement).files?.[0]
    if (!file) return toast.error("Zgjidhni një skedar.")
    if (file.size > 5 * 1024 * 1024) return toast.error("Skedari është më i madh se 5 MB.")
    if (!["application/pdf", "image/jpeg", "image/png"].includes(file.type)) return toast.error("Formati nuk lejohet (PDF, JPG, PNG).")
    const ext = file.type === "application/pdf" ? "pdf" : file.type === "image/png" ? "png" : "jpg"
    const path = `${me!.id}/diploma-${Date.now()}.${ext}`
    setBusy(true)
    try {
      const { error } = await supabase.storage.from("diplomas").upload(path, file, { contentType: file.type, upsert: false })
      if (error) throw error
      await rpc("set_diploma_path", { p_path: path })
      await refresh(); toast.success("Diploma u ngarkua. Do të verifikohet nga institucioni.")
    } catch (x) { toast.error(cleanErr(x)) } finally { setBusy(false) }
  }

  async function changePw(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const f = new FormData(form)
    const p1 = String(f.get("p1"))
    if (p1 !== String(f.get("p2"))) return toast.error("Fjalëkalimet nuk përputhen.")
    if (!strongPw(p1)) return toast.error("Fjalëkalimi është i dobët.")
    const { error } = await supabase.auth.updateUser({ password: p1 })
    if (error) return toast.error(cleanErr(error))
    form.reset(); toast.success("Fjalëkalimi u ndryshua.")
  }

  return (
    <>
      <PageHeader title={isT ? "Profili im" : "Llogaria ime"} sub={me.email} />
      <div className="grid gap-4 lg:grid-cols-2">
        {isT && (
          <>
            <Card>
              <CardContent>
                <h2 className="mb-3 text-xl font-semibold">Të dhënat personale</h2>
                <form onSubmit={saveProfile} className="space-y-3">
                  <div className="space-y-1.5"><Label htmlFor="pf-full_name">Emri dhe mbiemri *</Label><Input id="pf-full_name" name="full_name" required defaultValue={me.full_name} /></div>
                  <div className="space-y-1.5"><Label htmlFor="pf-personal_number">Numri personal *</Label><Input id="pf-personal_number" name="personal_number" required maxLength={20} defaultValue={me.personal_number ?? ""} /></div>
                  <div className="space-y-1.5"><Label htmlFor="pf-phone">Telefoni</Label><Input id="pf-phone" name="phone" defaultValue={me.phone ?? ""} /></div>
                  <div className="space-y-1.5"><Label htmlFor="pf-muni">Komuna</Label>
                    <Select value={muni} onValueChange={setMuni}><SelectTrigger id="pf-muni" className="w-full"><SelectValue placeholder="—" /></SelectTrigger>
                      <SelectContent>{MUNICIPALITIES.map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent></Select></div>
                  <div className="space-y-1.5"><Label htmlFor="pf-subj">Profili i diplomës</Label>
                    <Select value={subj} onValueChange={setSubj}><SelectTrigger id="pf-subj" className="w-full"><SelectValue placeholder="—" /></SelectTrigger>
                      <SelectContent>{SUBJECT_PROFILES.map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent></Select></div>
                  <Button type="submit" disabled={busy}>Ruaj</Button>
                </form>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="space-y-3">
                <h2 className="text-xl font-semibold">Diploma dhe verifikimi</h2>
                <p>Statusi: <Tag tone={vs[0]}>{vs[1]}</Tag></p>
                {me.verification_note && <p className="text-sm text-muted-foreground">Shënim: {me.verification_note}</p>}
                <p className="text-sm text-muted-foreground">Ngarkoni diplomën (PDF, JPG ose PNG, maks. 5 MB). Shihet vetëm nga ju dhe administratorët.</p>
                <form onSubmit={uploadDiploma} className="space-y-3">
                  <Input aria-label="Skedari i diplomës" name="diploma" type="file" accept="application/pdf,image/jpeg,image/png" />
                  <Button type="submit" disabled={busy}>Ngarko diplomën</Button>
                </form>
                {me.diploma_path && <Notice tone="ok">Dokument i ngarkuar.</Notice>}
              </CardContent>
            </Card>
          </>
        )}
        <Card>
          <CardContent>
            <h2 className="mb-3 text-xl font-semibold">Ndrysho fjalëkalimin</h2>
            <form onSubmit={changePw} className="space-y-3">
              <div className="space-y-1.5"><Label htmlFor="pf-p1">Fjalëkalimi i ri (min. 10, shkronjë e madhe, e vogël, numër)</Label><Input id="pf-p1" name="p1" type="password" required minLength={10} autoComplete="new-password" /></div>
              <div className="space-y-1.5"><Label htmlFor="pf-p2">Përsërit</Label><Input id="pf-p2" name="p2" type="password" required autoComplete="new-password" /></div>
              <Button type="submit">Ndrysho</Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </>
  )
}
