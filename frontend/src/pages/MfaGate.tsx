import { useEffect, useState, type FormEvent } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Notice, PageLoading } from "@/components/app/bits"
import { AuthFrame } from "@/pages/AuthPages"
import { useAuth } from "@/auth/AuthProvider"
import { cleanErr } from "@/lib/api"
import { supabase } from "@/lib/supabase"

interface Enroll { id: string; qr: string; secret: string }

/** Autentikim me dy hapa (TOTP) i detyrueshëm për administratorët. */
export function MfaGate() {
  const { aal, refresh, signOut } = useAuth()
  const [factorId, setFactorId] = useState<string | null>(null)
  const [enroll, setEnroll] = useState<Enroll | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [ready, setReady] = useState(false)
  const needsChallenge = aal.next === "aal2"

  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        const { data, error } = await supabase.auth.mfa.listFactors()
        if (error) throw error
        const verified = data.totp.find((f) => f.status === "verified")
        if (verified) { if (alive) { setFactorId(verified.id); setReady(true) } return }
        // pastro tentativat e papërfunduara, pastaj krijo faktor të ri
        for (const f of data.all.filter((x) => x.status === "unverified")) await supabase.auth.mfa.unenroll({ factorId: f.id })
        const { data: en, error: e2 } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: "Aplikacioni i autentikimit" })
        if (e2) throw e2
        if (alive) { setEnroll({ id: en.id, qr: en.totp.qr_code, secret: en.totp.secret }); setReady(true) }
      } catch (x) { if (alive) { setErr(cleanErr(x)); setReady(true) } }
    })()
    return () => { alive = false }
  }, [])

  async function onVerify(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setErr(null)
    const code = String(new FormData(e.currentTarget).get("code")).replace(/\s/g, "")
    const id = factorId ?? enroll?.id
    if (!id) return
    setBusy(true)
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: id, code })
    setBusy(false)
    if (error) return setErr(cleanErr(error))
    await refresh()
  }

  if (!ready) return <PageLoading />

  return (
    <AuthFrame>
      <h1 className="text-2xl font-bold">Verifikim me dy hapa</h1>
      {needsChallenge ? (
        <p className="text-sm text-muted-foreground">Shkruani kodin 6-shifror nga aplikacioni i autentikimit (Google Authenticator, Microsoft Authenticator, 1Password, etj.).</p>
      ) : (
        <>
          <Notice title="Kërkohet për administratorët">Për të mbrojtur të dhënat e kandidatëve, llogaria juaj duhet të ketë një aplikacion autentikimi.</Notice>
          <ol className="list-decimal space-y-1 pl-5 text-sm">
            <li>Hapni aplikacionin e autentikimit në telefon.</li>
            <li>Skanoni kodin QR më poshtë (ose shkruani çelësin).</li>
            <li>Shkruani kodin 6-shifror që shfaqet.</li>
          </ol>
          {enroll && (
            <div className="flex flex-col items-center gap-2 rounded-lg border bg-white p-4">
              <img src={enroll.qr} alt="Kodi QR për autentikim" className="size-44" />
              <code className="text-xs break-all text-muted-foreground">{enroll.secret}</code>
            </div>
          )}
        </>
      )}
      {err && <Notice tone="err">{err}</Notice>}
      <form onSubmit={onVerify} className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="mfa-code">Kodi 6-shifror</Label>
          <Input id="mfa-code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} required className="text-center text-xl tracking-[0.4em]" />
        </div>
        <Button type="submit" size="lg" className="w-full" disabled={busy || (!factorId && !enroll)}>Verifiko</Button>
      </form>
      <p className="text-sm"><button className="text-primary underline" onClick={() => void signOut()}>Dil</button></p>
    </AuthFrame>
  )
}
