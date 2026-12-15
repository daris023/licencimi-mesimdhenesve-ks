import { Check, Clock, Lightbulb, MapPin, X } from "lucide-react"
import { useState } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Progress } from "@/components/ui/progress"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ErrorBox, Notice, PageHeader, PageLoading, Tag, useAsync } from "@/components/app/bits"
import { useConfirm } from "@/components/app/confirm"
import { QuestionImage } from "@/components/app/QuestionImage"
import { useAuth } from "@/auth/AuthProvider"
import { cleanErr, fmt, rpc } from "@/lib/api"
import { examStore } from "@/lib/examStore"
import type { ActiveAttempt, AttemptResult } from "@/lib/types"
import { cn } from "@/lib/utils"
import { useOverview } from "@/pages/teacher/Home"

export function PracticePage() {
  const { profile } = useAuth()
  const nav = useNavigate()
  const { data: d, loading, error, reload } = useOverview(profile!.id)
  if (loading) return <PageLoading />
  if (error || !d) return <ErrorBox error={error ?? "Gabim"} onRetry={reload} />
  const hist = d.attempts.filter((a) => a.mode === "practice" && a.status !== "in_progress")

  async function start() {
    try { examStore.current = await rpc<ActiveAttempt>("start_attempt", { p_mode: "practice" }); nav("/take") }
    catch (e) { toast.error(cleanErr(e)) }
  }

  return (
    <>
      <PageHeader title="Provim ushtrimor" sub="Simulim i provimit, me rezultat dhe shpjegime pas dorëzimit. Pyetjet e ushtrimit janë të ndara nga ato të provimit zyrtar." />
      {d.active && <Notice>Keni një provim në vazhdim. <Button size="sm" className="ml-2" asChild><Link to="/take">Vazhdo</Link></Button></Notice>}
      <Card>
        <CardContent className="space-y-3">
          <h2 className="text-xl font-semibold">Rregullat</h2>
          <ul className="space-y-1 text-sm text-muted-foreground">
            <li>• {d.cfg.practice_question_count} pyetje, {d.cfg.practice_minutes} minuta</li>
            <li>• Rezultati dhe përgjigjet e sakta shfaqen vetëm pas dorëzimit</li>
            <li>• Mund ta përsërisni sa herë të dëshironi</li>
          </ul>
          <Button disabled={!!d.active} onClick={() => void start()}>Fillo ushtrimin</Button>
        </CardContent>
      </Card>
      {hist.length > 0 && (
        <Card className="mt-4">
          <CardContent>
            <h2 className="mb-2 text-xl font-semibold">Historiku</h2>
            <Table>
              <TableHeader><TableRow><TableHead>Data</TableHead><TableHead>Rezultati</TableHead><TableHead /></TableRow></TableHeader>
              <TableBody>
                {hist.map((a) => (
                  <TableRow key={a.id}><TableCell>{fmt(a.started_at)}</TableCell><TableCell>{Number(a.percent)}%</TableCell>
                    <TableCell><Link className="text-primary hover:underline" to={`/result/${a.id}`}>Shiko</Link></TableCell></TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </>
  )
}

export function ExamPage() {
  const { profile: me } = useAuth()
  const nav = useNavigate()
  const confirm = useConfirm()
  const [codes, setCodes] = useState<Record<string, string>>({})
  const { data: d, loading, error, reload } = useOverview(me!.id)
  if (loading) return <PageLoading />
  if (error || !d || !me) return <ErrorBox error={error ?? "Gabim"} onRetry={reload} />

  const now = Date.now()
  const regMap = Object.fromEntries(d.regs.map((r) => [r.session_id, r.status]))
  const official = d.attempts.filter((a) => a.mode === "official" && a.status !== "in_progress")
  const passed = official.some((a) => a.passed)
  const left = d.cfg.max_official_attempts - official.length
  const blocker = me.verification_status !== "verified" ? "Dosja juaj duhet të verifikohet nga institucioni para se të regjistroheni." : null
  const upcoming = d.sessions.filter((s) => s.is_open && new Date(s.ends_at).getTime() > now)

  const act = async (fn: () => Promise<void>, ok?: string) => {
    try { await fn(); if (ok) toast.success(ok); reload() } catch (e) { toast.error(cleanErr(e)) }
  }
  async function startOfficial(id: string, needsCode: boolean) {
    const code = codes[id]?.trim() ?? ""
    if (needsCode && !code) return void toast.error("Shkruani kodin e sallës që e shpall mbikëqyrësi.")
    const limit = d!.cfg.max_violations ? ` Pas ${d!.cfg.max_violations} daljeve nga dritarja provimi mbyllet si i pakaluar.` : ""
    if (!(await confirm({ message: `Provimi fillon menjëherë dhe koha nuk ndalet. Pyetjet dalin një nga një${d!.cfg.seconds_per_question ? ` (${d!.cfg.seconds_per_question} sekonda secila)` : ""} dhe nuk mund të ktheheni mbrapa. Dalja nga dritarja dhe kopjimi regjistrohen.${limit} Të vazhdohet?`, okText: "Fillo provimin" }))) return
    try {
      examStore.current = await rpc<ActiveAttempt>("start_attempt", { p_mode: "official", p_session: id, p_code: code || null })
      try { await document.documentElement.requestFullscreen?.() } catch { /* opsionale */ }
      nav("/take")
    } catch (e) { toast.error(cleanErr(e)) }
  }

  return (
    <>
      <PageHeader title="Provimi Shtetëror" sub={`${d.cfg.exam_question_count} pyetje · ${d.cfg.exam_minutes} minuta · kalimi ${d.cfg.pass_percent}% · ${Math.max(left, 0)} përpjekje të mbetura`} />
      {d.active && <Notice>Keni një provim në vazhdim. <Button size="sm" className="ml-2" asChild><Link to="/take">Vazhdo provimin</Link></Button></Notice>}
      {passed && <Notice tone="ok">Keni kaluar provimin. <Link className="underline" to="/certs">Shiko certifikatën</Link></Notice>}
      {blocker && <Notice>{blocker} <Link className="underline" to="/profile">Te profili</Link></Notice>}
      <div className="grid gap-4 md:grid-cols-2">
        {upcoming.length === 0 && <Card><CardContent>Aktualisht nuk ka sesione të hapura. Do të njoftoheni kur të shpallen.</CardContent></Card>}
        {upcoming.map((s) => {
          const reg = regMap[s.id] === "registered"
          const live = now >= new Date(s.starts_at).getTime() && now <= new Date(s.ends_at).getTime()
          return (
            <Card key={s.id}>
              <CardContent className="space-y-3">
                <h2 className="text-xl font-semibold">{s.title}</h2>
                {s.subject && <p className="font-semibold text-primary">Tema: {s.subject}</p>}
                <div className="space-y-1 text-sm text-muted-foreground">
                  <p className="flex items-center gap-2"><MapPin className="size-4 shrink-0" aria-label="Vendi" />{s.location || "—"}</p>
                  <p className="flex items-center gap-2"><Clock className="size-4 shrink-0" aria-label="Koha" />{fmt(s.starts_at)} – {fmt(s.ends_at)}</p>
                </div>
                {live && reg && !passed && s.requires_code && (
                  <div className="space-y-1.5">
                    <Label htmlFor={`code-${s.id}`}>Kodi i sallës</Label>
                    <Input id={`code-${s.id}`} autoComplete="off" value={codes[s.id] ?? ""} onChange={(e) => setCodes({ ...codes, [s.id]: e.target.value })} />
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  {reg && <Tag tone="ok">Regjistruar</Tag>}
                  {live && reg && !passed && <Button disabled={!!d.active} onClick={() => void startOfficial(s.id, s.requires_code)}>Fillo provimin</Button>}
                  {!reg && !passed && <Button disabled={!!blocker} onClick={() => void act(async () => { await rpc("register_for_session", { p_session: s.id }) }, "U regjistruat me sukses.")}>Regjistrohu</Button>}
                  {reg && !live && <Button variant="outline" size="sm" onClick={() => void act(async () => {
                    if (await confirm("Të anulohet regjistrimi?")) await rpc("cancel_registration", { p_session: s.id })
                  })}>Anulo</Button>}
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>
      {official.length > 0 && (
        <Card className="mt-4">
          <CardContent>
            <h2 className="mb-2 text-xl font-semibold">Përpjekjet tuaja</h2>
            <Table>
              <TableHeader><TableRow><TableHead>Data</TableHead><TableHead>Rezultati</TableHead><TableHead>Statusi</TableHead><TableHead /></TableRow></TableHeader>
              <TableBody>
                {official.map((a) => (
                  <TableRow key={a.id}><TableCell>{fmt(a.started_at)}</TableCell><TableCell>{Number(a.percent)}%</TableCell>
                    <TableCell><Tag tone={a.passed ? "ok" : "bad"}>{a.passed ? "Kaloi" : "Nuk kaloi"}</Tag></TableCell>
                    <TableCell><Link className="text-primary hover:underline" to={`/result/${a.id}`}>Detaje</Link></TableCell></TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </>
  )
}

export function ResultPage() {
  const { id = "" } = useParams()
  const { data: r, loading, error, reload } = useAsync(() => rpc<AttemptResult>("get_my_result", { p_attempt: id }), [id])
  if (loading) return <PageLoading />
  if (error || !r) return <ErrorBox error={error ?? "Gabim"} onRetry={reload} />
  const official = r.mode === "official"

  return (
    <>
      <PageHeader title="Rezultati" sub={r.subject ? `Tema: ${r.subject}` : undefined} />
      {r.terminated && <Notice tone="err">Provimi u mbyll sepse u tejkalua numri i lejuar i daljeve nga dritarja.</Notice>}
      <Card className="mb-4">
        <CardContent className="space-y-3">
          <div className="flex items-center gap-3">
            <div>
              <div className="font-heading text-4xl font-bold text-primary">{Number(r.percent)}%</div>
              <div className="text-sm text-muted-foreground">{r.score} nga {r.total} të sakta</div>
            </div>
            <span className="flex-1" />
            <Tag tone={r.passed ? "ok" : "bad"}>{r.passed ? "KALOI" : "NUK KALOI"}</Tag>
          </div>
          <p className="text-sm text-muted-foreground">
            Kalimi: {r.pass_percent}%. {official ? (r.passed ? "Certifikata juaj është gati." : "Për arsye sigurie, përgjigjet e provimit zyrtar nuk shfaqen. Studioni temat e dobëta.") : ""}
          </p>
          {r.certificate_code && <Button asChild><Link to="/certs">Shiko certifikatën</Link></Button>}
        </CardContent>
      </Card>
      <Card className="mb-4">
        <CardContent className="space-y-4">
          <h2 className="text-xl font-semibold">Analiza sipas temave</h2>
          {(r.topics ?? []).map((t) => {
            const p = Math.round((t.ok / t.n) * 100)
            return (
              <div key={t.topic_id}>
                <div className="mb-1 flex items-center"><b className="flex-1">{t.name}</b><Tag tone={p < 60 ? "bad" : "ok"}>{t.ok}/{t.n}</Tag></div>
                <Progress value={p} className="h-2" />
              </div>
            )
          })}
        </CardContent>
      </Card>
      {r.review && (
        <Card>
          <CardContent className="space-y-6">
            <h2 className="text-xl font-semibold">Shqyrtimi i përgjigjeve</h2>
            {r.review.map((q, i) => (
              <div key={q.id}>
                <b>{i + 1}. {q.body}</b>
                {q.image && <QuestionImage path={q.image} className="mt-2" />}
                {q.options.map((o, oi) => (
                  <div key={oi} className={cn("mt-2 rounded-lg border-[1.5px] px-4 py-3 text-sm",
                    oi === q.correct ? "border-success bg-success-soft" : q.chosen === oi ? "border-destructive bg-destructive/10" : "border-border")}>
                    {"ABCD"[oi]}. {o}
                    {oi === q.correct && <Check className="ml-2 inline size-4 text-success" aria-label="E saktë" />}
                    {q.chosen === oi && oi !== q.correct && <span className="ml-2 font-semibold text-destructive"><X className="inline size-4" /> zgjedhja juaj</span>}
                  </div>
                ))}
                {q.explanation && <p className="mt-2 text-sm text-muted-foreground"><Lightbulb className="mr-1.5 inline size-4" aria-label="Shpjegim" />{q.explanation}</p>}
              </div>
            ))}
          </CardContent>
        </Card>
      )}
      <div className="mt-4"><Button variant="outline" asChild><Link to="/">Ballina</Link></Button></div>
    </>
  )
}
