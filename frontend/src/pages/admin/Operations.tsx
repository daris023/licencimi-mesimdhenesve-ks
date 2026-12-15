import { Plus } from "lucide-react"
import { useState, type FormEvent } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ErrorBox, PageHeader, PageLoading, Tag, useAsync } from "@/components/app/bits"
import { useConfirm } from "@/components/app/confirm"
import { FormDialog, type Values } from "@/components/app/FormDialog"
import { cleanErr, fmt, fmtDate, fromLocalInput, q, rpc, toLocalInput } from "@/lib/api"
import { supabase } from "@/lib/supabase"
import type { ExamConfig, ExamSession, Topic } from "@/lib/types"

/* ---------------- SESIONET ---------------- */
const newCode = () => {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
  return Array.from(crypto.getRandomValues(new Uint8Array(8)), (n) => abc[n % abc.length]).join("")
}
export function SessionsPage() {
  const [dlg, setDlg] = useState<null | { s?: ExamSession; code: string }>(null)
  const [regs, setRegs] = useState<null | { s: ExamSession; rows: { full_name: string; email: string; personal_number: string | null; municipality: string | null; status: string }[] }>(null)
  const { data, loading, error, reload } = useAsync(async () => {
    const [sessions, rg, codes, topics] = await Promise.all([
      q<ExamSession[]>(supabase.from("exam_sessions").select("*").order("starts_at", { ascending: false })),
      q<{ session_id: string; status: string }[]>(supabase.from("registrations").select("session_id,status")),
      q<{ session_id: string; code: string }[]>(supabase.from("session_codes").select("*")),
      q<Topic[]>(supabase.from("topics").select("*").order("sort_order")),
    ])
    const cnt: Record<string, number> = {}
    rg.filter((r) => r.status === "registered").forEach((r) => { cnt[r.session_id] = (cnt[r.session_id] ?? 0) + 1 })
    return { sessions, cnt, topics, codes: Object.fromEntries(codes.map((c) => [c.session_id, c.code])) as Record<string, string> }
  }, [])
  if (loading) return <PageLoading />
  if (error || !data) return <ErrorBox error={error ?? "Gabim"} onRetry={reload} />

  async function showRegs(s: ExamSession) {
    try { setRegs({ s, rows: await rpc("admin_session_registrations", { p_session: s.id }) }) } catch (e) { toast.error(cleanErr(e)) }
  }

  return (
    <>
      <PageHeader title="Sesionet e provimit" sub="Kandidatët e verifikuar regjistrohen në sesione. Provimi hapet vetëm brenda dritares kohore." actions={<Button onClick={() => setDlg({ code: newCode() })}><Plus /> Sesion i ri</Button>} />
      <Card>
        <CardContent>
          <Table>
            <TableHeader><TableRow><TableHead>Sesioni</TableHead><TableHead>Koha</TableHead><TableHead>Regjistruar</TableHead><TableHead>Statusi</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>
              {data.sessions.length === 0 && <TableRow><TableCell colSpan={5}>Asnjë sesion.</TableCell></TableRow>}
              {data.sessions.map((s) => (
                <TableRow key={s.id}>
                  <TableCell><b>{s.title}</b><div className="text-xs text-muted-foreground">{s.subject && <>Tema: {s.subject}<br /></>}{s.location}{data.codes[s.id] && <><br />Kodi i sallës: <code className="font-bold text-foreground">{data.codes[s.id]}</code></>}</div></TableCell>
                  <TableCell>{fmt(s.starts_at)}<br />{fmt(s.ends_at)}</TableCell>
                  <TableCell>{data.cnt[s.id] ?? 0} / {s.capacity}</TableCell>
                  <TableCell><Tag tone={s.is_open ? "ok" : "bad"}>{s.is_open ? "Hapur" : "Mbyllur"}</Tag></TableCell>
                  <TableCell><div className="flex gap-1.5"><Button size="sm" variant="outline" onClick={() => void showRegs(s)}>Lista</Button><Button size="sm" variant="outline" onClick={() => setDlg({ s, code: data.codes[s.id] ?? "" })}>Ndrysho</Button></div></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      {dlg && (
        <FormDialog open title={dlg.s ? "Ndrysho sesionin" : "Sesion i ri"} onOpenChange={(o) => !o && setDlg(null)}
          fields={[
            { name: "title", label: "Titulli", required: true },
            { name: "subject", label: "Tema e provimit (shkruhet në certifikatë)", required: true, help: "P.sh. Matematikë, Gjuhë shqipe, Arsim fillor." },
            { name: "topic_ids", label: "Temat nga të cilat merren pyetjet", type: "checks", options: data.topics.map((t) => [t.id, t.name] as [string, string]), help: "Pa zgjedhje = të gjitha temat." },
            { name: "question_count", label: "Numri i pyetjeve (bosh = sipas cilësimeve)", type: "number", min: 5, max: 200 },
            { name: "code", label: "Kodi i sallës (min. 6; bosh = pa kod)", help: "Mbikëqyrësi e shpall në sallë. Pa të, provimi nuk hapet." },
            { name: "location", label: "Vendi (qendra e provimit)" },
            { name: "starts_at", label: "Fillon", type: "datetime-local", required: true }, { name: "ends_at", label: "Mbaron (dritarja kur lejohet fillimi)", type: "datetime-local", required: true },
            { name: "capacity", label: "Kapaciteti", type: "number", min: 1, required: true }, { name: "is_open", label: "I hapur për regjistrim", type: "checkbox" },
          ]}
          initial={{ subject: dlg.s?.subject ?? "", topic_ids: (dlg.s?.topic_ids ?? []).join(","), question_count: dlg.s?.question_count ?? "", code: dlg.code, title: dlg.s?.title ?? "", location: dlg.s?.location ?? "", starts_at: toLocalInput(dlg.s?.starts_at), ends_at: toLocalInput(dlg.s?.ends_at), capacity: dlg.s?.capacity ?? 100, is_open: dlg.s?.is_open ?? true }}
          onSubmit={async (v: Values) => {
            const code = String(v.code).trim()
            if (code && code.length < 6) throw new Error("Kodi i sallës duhet të ketë së paku 6 karaktere.")
            const row = { title: v.title, location: v.location, starts_at: fromLocalInput(String(v.starts_at)), ends_at: fromLocalInput(String(v.ends_at)), capacity: v.capacity, is_open: v.is_open,
              subject: String(v.subject).trim(), topic_ids: String(v.topic_ids).split(",").filter(Boolean), question_count: v.question_count }
            let id = dlg.s?.id
            if (id) await q(supabase.from("exam_sessions").update(row).eq("id", id))
            else {
              const { data: u } = await supabase.auth.getUser()
              id = (await q<{ id: string }>(supabase.from("exam_sessions").insert({ ...row, created_by: u.user?.id }).select("id").single())).id
            }
            await rpc("admin_set_session_code", { p_session: id, p_code: code })
            reload()
          }} />
      )}
      {regs && (
        <Dialog open onOpenChange={(o) => !o && setRegs(null)}>
          <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
            <DialogHeader><DialogTitle className="font-heading text-xl">{regs.s.title}</DialogTitle></DialogHeader>
            <p className="text-sm text-muted-foreground">{regs.rows.filter((r) => r.status === "registered").length} të regjistruar</p>
            <Table>
              <TableHeader><TableRow><TableHead>Emri</TableHead><TableHead>Nr. personal</TableHead><TableHead>Komuna</TableHead><TableHead>Statusi</TableHead></TableRow></TableHeader>
              <TableBody>
                {regs.rows.map((r, i) => (
                  <TableRow key={i}><TableCell>{r.full_name}<div className="text-xs text-muted-foreground">{r.email}</div></TableCell><TableCell>{r.personal_number}</TableCell><TableCell>{r.municipality}</TableCell><TableCell>{r.status === "registered" ? "Regjistruar" : "Anuluar"}</TableCell></TableRow>
                ))}
              </TableBody>
            </Table>
            <div className="flex gap-2"><Button variant="outline" onClick={() => window.print()}>Shtyp listën</Button><Button onClick={() => setRegs(null)}>Mbyll</Button></div>
          </DialogContent>
        </Dialog>
      )}
    </>
  )
}

/* ---------------- PËRPJEKJET ---------------- */
interface AttemptAdm { id: string; full_name: string; email: string; mode: string; started_at: string; submitted_at: string | null; status: string; percent: number | null; passed: boolean | null; integrity_flags: number; session_title: string | null; duration_seconds: number | null; terminated: boolean }

export function AttemptsPage() {
  const confirm = useConfirm()
  const [mode, setMode] = useState("official")
  const [flagged, setFlagged] = useState(false)
  const [applied, setApplied] = useState({ mode: "official", flagged: false })
  const { data, loading, error, reload } = useAsync(
    () => rpc<AttemptAdm[]>("admin_list_attempts", { p_mode: applied.mode === "all" ? null : applied.mode, p_flagged_only: applied.flagged, p_limit: 100, p_offset: 0 }),
    [applied],
  )
  const release = async (a: AttemptAdm) => {
    if (!(await confirm({ message: `Të lejohet ${a.full_name} ta vazhdojë provimin në pajisje tjetër? Bëjeni vetëm pasi ta keni verifikuar identitetin.`, okText: "Lejo" }))) return
    try { await rpc("admin_release_attempt", { p_attempt: a.id }); toast.success("U lejua. Kandidati le të hyjë dhe të vazhdojë.") } catch (e) { toast.error(cleanErr(e)) }
  }
  return (
    <>
      <PageHeader title="Përpjekjet dhe siguria" sub="Sinjalizimet regjistrohen kur kandidati del nga dritarja, kopjon ose ngjit. 3+ ngjarje shënohen për shqyrtim. Pas kufirit të daljeve provimi zyrtar mbyllet si i pakaluar. Nëse prishet kompjuteri, lejoni pajisje tjetër. Kohëzgjatja shumë e shkurtër mund të tregojë anomali." />
      <form className="mb-4 flex flex-wrap items-center gap-3" onSubmit={(e: FormEvent) => { e.preventDefault(); setApplied({ mode, flagged }) }}>
        <Select value={mode} onValueChange={setMode}>
          <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="official">Provime zyrtare</SelectItem><SelectItem value="practice">Ushtrime</SelectItem><SelectItem value="all">Të gjitha</SelectItem></SelectContent>
        </Select>
        <label className="flex items-center gap-2 text-sm"><Checkbox checked={flagged} onCheckedChange={(c) => setFlagged(c === true)} /> Vetëm të sinjalizuara</label>
        <Button type="submit">Filtro</Button>
      </form>
      {loading ? <PageLoading /> : error || !data ? <ErrorBox error={error ?? "Gabim"} onRetry={reload} /> : (
        <Card>
          <CardContent>
            <Table>
              <TableHeader><TableRow><TableHead>Kandidati</TableHead><TableHead>Lloji</TableHead><TableHead>Fillimi</TableHead><TableHead>Kohëzgjatja</TableHead><TableHead>Rezultati</TableHead><TableHead>Sinjalizime</TableHead></TableRow></TableHeader>
              <TableBody>
                {data.length === 0 && <TableRow><TableCell colSpan={6}>Asnjë rezultat.</TableCell></TableRow>}
                {data.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell><b>{a.full_name}</b><div className="text-xs text-muted-foreground">{a.email}</div></TableCell>
                    <TableCell>{a.mode === "official" ? "Zyrtar" : "Ushtrim"}{a.session_title && <div className="text-xs text-muted-foreground">{a.session_title}</div>}</TableCell>
                    <TableCell>{fmt(a.started_at)}</TableCell>
                    <TableCell>{a.duration_seconds != null ? `${Math.floor(a.duration_seconds / 60)} min${a.duration_seconds < 600 && a.mode === "official" ? " ⚠️" : ""}` : "—"}</TableCell>
                    <TableCell>{a.percent == null ? "—" : `${Number(a.percent)}%`} {a.passed != null && <Tag tone={a.passed ? "ok" : "bad"}>{a.passed ? "Kaloi" : "Jo"}</Tag>}</TableCell>
                    <TableCell>{a.integrity_flags ? <Tag tone={a.integrity_flags >= 3 ? "bad" : "warn"}>{a.integrity_flags}</Tag> : "0"}{a.terminated && <> <Tag tone="bad">Mbyllur për shkelje</Tag></>}
                      {a.mode === "official" && a.status === "in_progress" && <div><Button size="sm" variant="outline" className="mt-1" onClick={() => void release(a)}>Lejo pajisje tjetër</Button></div>}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </>
  )
}

/* ---------------- CERTIFIKATAT ---------------- */
interface CertAdm { id: string; code: string; issued_at: string; revoked: boolean; revoked_reason: string | null; full_name: string; email: string }

export function CertsAdminPage() {
  const [revoke, setRevoke] = useState<CertAdm | null>(null)
  const { data, loading, error, reload } = useAsync(() => rpc<CertAdm[]>("admin_list_certificates", { p_limit: 200 }), [])
  if (loading) return <PageLoading />
  if (error || !data) return <ErrorBox error={error ?? "Gabim"} onRetry={reload} />
  return (
    <>
      <PageHeader title="Certifikatat e lëshuara" />
      <Card>
        <CardContent>
          <Table>
            <TableHeader><TableRow><TableHead>Mbajtësi</TableHead><TableHead>Kodi</TableHead><TableHead>Data</TableHead><TableHead>Statusi</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>
              {data.length === 0 && <TableRow><TableCell colSpan={5}>Asnjë certifikatë.</TableCell></TableRow>}
              {data.map((c) => (
                <TableRow key={c.id}>
                  <TableCell><b>{c.full_name}</b><div className="text-xs text-muted-foreground">{c.email}</div></TableCell>
                  <TableCell><code className="rounded bg-secondary px-2 py-0.5 text-xs">{c.code}</code></TableCell>
                  <TableCell>{fmtDate(c.issued_at)}</TableCell>
                  <TableCell><Tag tone={c.revoked ? "bad" : "ok"}>{c.revoked ? "Shfuqizuar" : "E vlefshme"}</Tag>{c.revoked_reason && <div className="text-xs text-muted-foreground">{c.revoked_reason}</div>}</TableCell>
                  <TableCell>{!c.revoked && <Button size="sm" variant="destructive" onClick={() => setRevoke(c)}>Shfuqizo</Button>}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      {revoke && (
        <FormDialog open title="Shfuqizo certifikatën" submitText="Shfuqizo" onOpenChange={(o) => !o && setRevoke(null)}
          fields={[{ name: "reason", label: "Arsyeja", type: "textarea", rows: 3, required: true }]}
          onSubmit={async (v: Values) => { await rpc("admin_revoke_certificate", { p_cert: revoke.id, p_reason: v.reason }); reload() }} />
      )}
    </>
  )
}

/* ---------------- CILËSIMET ---------------- */
export function ConfigPage() {
  const { data: c, loading, error, reload } = useAsync(() => q<ExamConfig>(supabase.from("exam_config").select("*").eq("id", 1).single()), [])
  const [busy, setBusy] = useState(false)
  if (loading) return <PageLoading />
  if (error || !c) return <ErrorBox error={error ?? "Gabim"} onRetry={reload} />
  const fields: [keyof ExamConfig, string, number, number, number][] = [
    ["exam_question_count", "Pyetje në provimin zyrtar", 5, 200, 1], ["exam_minutes", "Kohëzgjatja e provimit (minuta)", 5, 240, 1],
    ["practice_question_count", "Pyetje në ushtrim", 5, 100, 1], ["practice_minutes", "Kohëzgjatja e ushtrimit (minuta)", 5, 240, 1],
    ["pass_percent", "Pragu i kalimit (%)", 1, 100, 0.5], ["max_official_attempts", "Numri maksimal i përpjekjeve zyrtare", 1, 20, 1],
    ["seconds_per_question", "Sekonda për çdo pyetje në provimin zyrtar (15–600, 0 = pa kufi)", 0, 600, 1],
    ["retake_wait_days", "Ditë pritjeje mes përpjekjeve", 0, 365, 1],
    ["max_violations", "Dalje nga dritarja para mbylljes së provimit (0 = pa mbyllje)", 0, 20, 1],
  ]
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true)
    const fd = new FormData(e.currentTarget); const row: Record<string, number> = {}
    fields.forEach(([k]) => { row[k] = Number(fd.get(k)) })
    try { await q(supabase.from("exam_config").update(row).eq("id", 1)); toast.success("Cilësimet u ruajtën."); reload() } catch (x) { toast.error(cleanErr(x)) } finally { setBusy(false) }
  }
  return (
    <>
      <PageHeader title="Cilësimet e provimit" sub="Ndryshimet vlejnë për përpjekjet e reja. Çdo ndryshim regjistrohet." />
      <Card className="max-w-xl">
        <CardContent>
          <form onSubmit={save} className="space-y-3">
            {fields.map(([k, l, min, max, step]) => (
              <div key={k} className="space-y-1.5"><Label htmlFor={`cfg-${k}`}>{l}</Label><Input id={`cfg-${k}`} name={k} type="number" required min={min} max={max} step={step} defaultValue={c[k]} /></div>
            ))}
            <Button type="submit" disabled={busy}>Ruaj</Button>
          </form>
        </CardContent>
      </Card>
    </>
  )
}

/* ---------------- REGJISTRI ---------------- */
interface AuditRow { id: number; actor_id: string | null; action: string; target: string | null; meta: unknown; created_at: string }

export function AuditPage() {
  const { data, loading, error, reload } = useAsync(async () => {
    const rows = await q<AuditRow[]>(supabase.from("audit_log").select("*").order("created_at", { ascending: false }).limit(300))
    const ids = [...new Set(rows.map((r) => r.actor_id).filter((x): x is string => !!x))]
    const profs = ids.length ? await q<{ id: string; full_name: string; email: string }[]>(supabase.from("profiles").select("id,full_name,email").in("id", ids)) : []
    return { rows, pm: Object.fromEntries(profs.map((p) => [p.id, p])) }
  }, [])
  if (loading) return <PageLoading />
  if (error || !data) return <ErrorBox error={error ?? "Gabim"} onRetry={reload} />
  return (
    <>
      <PageHeader title="Regjistri i veprimeve" sub="Çdo veprim administrativ dhe çdo provim zyrtar regjistrohen. Regjistri nuk mund të ndryshohet ose fshihet." />
      <Card>
        <CardContent>
          <Table>
            <TableHeader><TableRow><TableHead>Koha</TableHead><TableHead>Kush</TableHead><TableHead>Veprimi</TableHead><TableHead>Objekti</TableHead></TableRow></TableHeader>
            <TableBody>
              {data.rows.map((r) => {
                const p = r.actor_id ? data.pm[r.actor_id] : null
                return (
                  <TableRow key={r.id}>
                    <TableCell className="whitespace-nowrap">{fmt(r.created_at)}</TableCell>
                    <TableCell>{r.actor_id ? (p?.full_name || p?.email || r.actor_id.slice(0, 8)) : "sistemi"}</TableCell>
                    <TableCell><Tag tone="blue">{r.action}</Tag></TableCell>
                    <TableCell className="max-w-xs text-xs break-all whitespace-normal text-muted-foreground">{String(r.target ?? "").slice(0, 40)}{r.meta ? ` · ${JSON.stringify(r.meta).slice(0, 120)}` : ""}</TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </>
  )
}
