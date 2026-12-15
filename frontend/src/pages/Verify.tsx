import { ArrowLeft } from "lucide-react"
import { useEffect, useState, type FormEvent } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Notice } from "@/components/app/bits"
import { AuthFrame } from "@/pages/AuthPages"
import { cleanErr, fmtDate, rpc } from "@/lib/api"

interface Res { valid: boolean; revoked?: boolean; holder?: string; issued_at?: string; subject?: string }

/** Faqe publike: komunat dhe punëdhënësit kontrollojnë autenticitetin e certifikatës. */
export function VerifyPage() {
  const [params] = useSearchParams()
  const [code, setCode] = useState(params.get("code") ?? "")
  const [res, setRes] = useState<Res | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function check(c: string) {
    if (!c.trim()) return
    setBusy(true); setErr(null); setRes(null)
    try { setRes(await rpc<Res>("verify_certificate", { p_code: c.trim() })) } catch (e) { setErr(cleanErr(e)) } finally { setBusy(false) }
  }
  useEffect(() => { const c = params.get("code"); if (c) void check(c) }, []) // eslint-disable-line react-hooks/exhaustive-deps

  function onSubmit(e: FormEvent) { e.preventDefault(); void check(code) }

  return (
    <AuthFrame>
      <h1 className="text-2xl font-bold">Verifiko certifikatën</h1>
      <p className="text-sm text-muted-foreground">Komunat dhe punëdhënësit kontrollojnë autenticitetin këtu.</p>
      {err && <Notice tone="err">{err}</Notice>}
      {res && (res.valid
        ? <Notice tone="ok" title="Certifikatë e vlefshme">Mbajtësi: <b>{res.holder}</b><br />Lëshuar: {fmtDate(res.issued_at)}{res.subject && <><br />Tema: {res.subject}</>}</Notice>
        : res.revoked ? <Notice tone="err">Kjo certifikatë është shfuqizuar.</Notice> : <Notice tone="err">Kodi nuk u gjet.</Notice>)}
      <form onSubmit={onSubmit} className="space-y-3">
        <div className="space-y-1.5"><Label htmlFor="cert-code">Kodi i certifikatës</Label><Input id="cert-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="KS-XXXXXXXXXXXX" required /></div>
        <Button type="submit" size="lg" className="w-full" disabled={busy}>Kontrollo</Button>
      </form>
      <p className="text-sm"><Link to="/" className="text-primary underline"><ArrowLeft className="mr-1 inline size-4" />Kthehu</Link></p>
    </AuthFrame>
  )
}
