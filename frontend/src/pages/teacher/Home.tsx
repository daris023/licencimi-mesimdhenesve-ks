import { Link } from "react-router-dom"
import { Check } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { ErrorBox, Notice, PageHeader, PageLoading, Stat, Tag, useAsync } from "@/components/app/bits"
import { useAuth } from "@/auth/AuthProvider"
import { q, rpc } from "@/lib/api"
import { supabase } from "@/lib/supabase"
import type { ActiveAttempt, AttemptRow, ExamConfig, ExamSession, Registration } from "@/lib/types"
import { cn } from "@/lib/utils"

const JOURNEY = [
  "Regjistrimi në platformë", "Plotësimi i profilit dhe ngarkimi i diplomës", "Verifikimi i dosjes nga institucioni", "Përgatitja (mësime dhe ushtrime)",
  "Regjistrimi në sesionin e provimit", "Provimi Shtetëror", "Licenca e përkohshme", "Viti i praktikës me mentor", "Licenca e karrierës", "Rilicencimi",
]

export function useOverview(uid: string) {
  return useAsync(async () => {
    const [cfg, sessions, regs, attempts, active, lessons, prog] = await Promise.all([
      q<ExamConfig>(supabase.from("exam_config").select("*").eq("id", 1).single()),
      q<ExamSession[]>(supabase.from("exam_sessions").select("*").order("starts_at")),
      q<Registration[]>(supabase.from("registrations").select("*").eq("user_id", uid)),
      q<AttemptRow[]>(supabase.from("attempts").select("id,mode,status,started_at,submitted_at,percent,passed,session_id").eq("user_id", uid).order("started_at", { ascending: false })),
      rpc<ActiveAttempt | null>("get_active_attempt"),
      q<{ id: string }[]>(supabase.from("lessons").select("id").eq("published", true)),
      q<{ lesson_id: string }[]>(supabase.from("lesson_progress").select("lesson_id").eq("user_id", uid)),
    ])
    return { cfg, sessions, regs, attempts, active, lessons, prog }
  }, [uid])
}

export function HomePage() {
  const { profile: me } = useAuth()
  const { data: d, loading, error, reload } = useOverview(me!.id)
  if (loading) return <PageLoading />
  if (error || !d || !me) return <ErrorBox error={error ?? "Gabim"} onRetry={reload} />

  const pct = d.lessons.length ? Math.round((d.prog.length / d.lessons.length) * 100) : 0
  const official = d.attempts.filter((a) => a.mode === "official" && a.status !== "in_progress")
  const passed = official.some((a) => a.passed)
  const registered = d.regs.some((r) => r.status === "registered")
  const profileOk = !!(me.full_name && me.personal_number && me.municipality)
  let cur = 1
  if (profileOk && me.diploma_path) cur = 2
  if (me.verification_status === "verified") cur = 3
  if (me.verification_status === "verified" && pct >= 50) cur = 4
  if (registered) cur = 5
  if (passed) cur = 6
  const bestPractice = d.attempts.filter((a) => a.mode === "practice" && a.percent != null).reduce((b, a) => Math.max(b, Number(a.percent)), 0)
  const vs = { pending: ["warn", "Në pritje të verifikimit"], verified: ["ok", "I verifikuar"], rejected: ["bad", "I refuzuar"] }[me.verification_status] as ["warn" | "ok" | "bad", string]

  return (
    <>
      <PageHeader title={`Mirësevjen, ${me.full_name || me.email}`} sub="Rruga juaj drejt licencës së mësimdhënësit." />
      {d.active && <Notice><b>Keni një provim në vazhdim.</b> <Button size="sm" className="ml-2" asChild><Link to="/take">Vazhdo provimin</Link></Button></Notice>}
      {(!profileOk || !me.diploma_path) && <Notice>Plotësoni profilin (emri, numri personal, komuna) dhe ngarkoni diplomën që të verifikohet dosja juaj. <Link className="underline" to="/profile">Te profili</Link></Notice>}
      <div className="mb-4 grid gap-4 sm:grid-cols-3">
        <Stat label={`Materiali i studiuar (${d.prog.length}/${d.lessons.length})`} value={`${pct}%`} />
        <Stat label="Rezultati më i mirë në ushtrim" value={`${Math.round(bestPractice)}%`} />
        <Stat label="Statusi i dosjes" value={<Tag tone={vs[0]}>{vs[1]}</Tag>} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardContent>
            <h2 className="mb-3 text-xl font-semibold">Rruga juaj</h2>
            <ol>
              {JOURNEY.map((t, i) => (
                <li key={t} className="relative flex gap-3.5 py-2">
                  {i < JOURNEY.length - 1 && <span className="absolute top-10 bottom-[-8px] left-3.5 w-0.5 bg-border" />}
                  <span className={cn(
                    "z-10 flex size-7 shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold",
                    i < cur ? "border-primary bg-primary text-primary-foreground" : i === cur ? "border-gold bg-gold text-foreground ring-4 ring-gold-soft" : "border-border bg-card text-muted-foreground",
                  )}>{i < cur ? <Check className="size-4" /> : i + 1}</span>
                  <span className={cn("pt-0.5 font-semibold", i > cur && "text-muted-foreground")}>{t}</span>
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
        <div className="space-y-4">
          <Card>
            <CardContent className="space-y-3">
              <h2 className="text-xl font-semibold">Hapi tjetër</h2>
              <NextStep passed={passed} registered={registered} />
            </CardContent>
          </Card>
          <Card>
            <CardContent>
              <h2 className="mb-2 text-xl font-semibold">Rregullat e provimit</h2>
              <ul className="space-y-1 text-sm text-muted-foreground">
                <li>• {d.cfg.exam_question_count} pyetje, {d.cfg.exam_minutes} minuta.</li>
                <li>• Kalimi: {d.cfg.pass_percent}%.</li>
                <li>• Pyetjet dhe renditja e përgjigjeve janë unike për çdo kandidat.</li>
                <li>• Maksimumi {d.cfg.max_official_attempts} përpjekje, me pritje {d.cfg.retake_wait_days} ditë mes tyre.</li>
                <li>• Një pyetje në ekran{d.cfg.seconds_per_question > 0 ? `, ${d.cfg.seconds_per_question} sekonda për secilën` : ""}; nuk ka kthim mbrapa.</li>
                <li>• Dalja nga dritarja, kopjimi dhe ngjitja regjistrohen.</li>
                {d.cfg.max_violations > 0 && <li>• Pas {d.cfg.max_violations} daljeve nga dritarja provimi mbyllet si i pakaluar.</li>}
              </ul>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  )
}

function NextStep({ passed, registered }: { passed: boolean; registered: boolean }) {
  const { profile: me } = useAuth()
  if (!me) return null
  const L = (to: string, text: string) => <Button asChild><Link to={to}>{text}</Link></Button>
  if (passed) return <><p>Urime! Keni kaluar provimin shtetëror.</p>{L("/certs", "Shiko certifikatën")}</>
  if (!me.full_name || !me.personal_number || !me.diploma_path) return <><p>Plotësoni profilin dhe ngarkoni diplomën.</p>{L("/profile", "Te profili")}</>
  if (me.verification_status === "rejected") return <><p>Dosja u refuzua: {me.verification_note || "kontaktoni institucionin"}. Ngarkoni dokumentin e saktë.</p>{L("/profile", "Te profili")}</>
  if (me.verification_status === "pending") return <><p>Dosja po shqyrtohet. Ndërkohë studioni materialet.</p>{L("/lessons", "Hap mësimet")}</>
  if (!registered) return <><p>Dosja juaj është verifikuar. Regjistrohuni në një sesion provimi.</p>{L("/exam", "Sesionet e provimit")}</>
  return <><p>Jeni të regjistruar. Provimi hapet në datën e sesionit.</p>{L("/exam", "Shiko sesionin")}</>
}
