import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { toast } from "sonner"
import { Flag } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { ErrorBox, PageLoading, Tag, useAsync } from "@/components/app/bits"
import { useConfirm } from "@/components/app/confirm"
import { useAuth } from "@/auth/AuthProvider"
import { cleanErr, rpc } from "@/lib/api"
import { examStore } from "@/lib/examStore"
import { supabase } from "@/lib/supabase"
import type { ActiveAttempt } from "@/lib/types"
import { cn } from "@/lib/utils"

export function RunnerPage() {
  const { data: ex, loading, error, reload } = useAsync(async () => {
    let a = examStore.current
    examStore.current = null
    if (!a) a = await rpc<ActiveAttempt | null>("get_active_attempt")
    return a
  }, [])
  if (loading) return <PageLoading />
  if (error) return <ErrorBox error={error} onRetry={reload} />
  if (!ex) return (
    <Card><CardContent className="space-y-3"><h2 className="text-xl font-semibold">Nuk keni provim aktiv</h2><Button asChild><Link to="/exam">Te provimi</Link></Button></CardContent></Card>
  )
  return <Runner ex={ex} />
}

type Kind = "blur" | "visibility_hidden" | "copy" | "paste" | "contextmenu" | "fullscreen_exit" | "print"

function Runner({ ex }: { ex: ActiveAttempt }) {
  const nav = useNavigate()
  const confirm = useConfirm()
  const { profile } = useAuth()
  const official = ex.mode === "official"
  const qs = ex.questions
  const [i, setI] = useState(0)
  const [answers, setAnswers] = useState<Record<string, number>>({ ...(ex.answers ?? {}) })
  const [flags, setFlags] = useState<Set<string>>(new Set())
  const [left, setLeft] = useState(0)
  const [submitting, setSubmitting] = useState(false)
  const submittingRef = useRef(false)
  const pending = useRef<Set<PromiseLike<unknown>>>(new Set())
  const offset = useMemo(() => new Date(ex.server_now).getTime() - Date.now(), [ex.server_now])
  const deadline = useMemo(() => new Date(ex.deadline_at).getTime(), [ex.deadline_at])

  const log = useCallback((kind: Kind) => {
    if (official && !submittingRef.current) void supabase.rpc("log_integrity_event", { p_attempt: ex.attempt_id, p_kind: kind })
  }, [official, ex.attempt_id])

  const submit = useCallback(async (auto: boolean) => {
    if (submittingRef.current) return
    submittingRef.current = true; setSubmitting(true)
    await Promise.allSettled([...pending.current])
    try {
      await rpc("submit_attempt", { p_attempt: ex.attempt_id })
    } catch (e) {
      submittingRef.current = false; setSubmitting(false); toast.error(cleanErr(e)); return
    }
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
    if (auto) toast("Koha mbaroi. Provimi u dorëzua automatikisht.")
    nav(`/result/${ex.attempt_id}`, { replace: true })
  }, [ex.attempt_id, nav])

  // Numëruesi (koha llogaritet sipas serverit)
  useEffect(() => {
    const tick = () => {
      const s = Math.max(0, Math.floor((deadline - (Date.now() + offset)) / 1000))
      setLeft(s)
      if (s <= 0) void submit(true)
    }
    tick()
    const t = setInterval(tick, 1000)
    return () => clearInterval(t)
  }, [deadline, offset, submit])

  // Mbrojtjet dhe regjistrimi i ngjarjeve
  useEffect(() => {
    document.body.classList.add("inexam")
    const onVis = () => { if (document.hidden) log("visibility_hidden") }
    const onBlur = () => log("blur")
    const onCopy = (e: Event) => { e.preventDefault(); log("copy") }
    const onPaste = (e: Event) => { e.preventDefault(); log("paste") }
    const onCtx = (e: Event) => { e.preventDefault(); log("contextmenu") }
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase()
      if ((e.ctrlKey || e.metaKey) && ["c", "v", "x", "p", "s", "u", "a"].includes(k)) { e.preventDefault(); log(k === "p" ? "print" : "copy") }
      if (e.key === "PrintScreen") log("print")
    }
    const onFs = () => { if (!document.fullscreenElement) log("fullscreen_exit") }
    const onUnload = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = "" }
    const onPrint = () => log("print")
    document.addEventListener("visibilitychange", onVis)
    window.addEventListener("blur", onBlur)
    document.addEventListener("copy", onCopy); document.addEventListener("cut", onCopy); document.addEventListener("paste", onPaste)
    document.addEventListener("contextmenu", onCtx); document.addEventListener("keydown", onKey)
    document.addEventListener("fullscreenchange", onFs)
    window.addEventListener("beforeunload", onUnload); window.addEventListener("beforeprint", onPrint)
    return () => {
      document.body.classList.remove("inexam")
      document.removeEventListener("visibilitychange", onVis); window.removeEventListener("blur", onBlur)
      document.removeEventListener("copy", onCopy); document.removeEventListener("cut", onCopy); document.removeEventListener("paste", onPaste)
      document.removeEventListener("contextmenu", onCtx); document.removeEventListener("keydown", onKey)
      document.removeEventListener("fullscreenchange", onFs)
      window.removeEventListener("beforeunload", onUnload); window.removeEventListener("beforeprint", onPrint)
    }
  }, [log])

  function save(qid: string, choice: number | null) {
    const p = supabase.rpc("save_answer", { p_attempt: ex.attempt_id, p_question: qid, p_choice: choice }).then(({ error }) => {
      if (error) toast.error("Përgjigja nuk u ruajt: " + cleanErr(error))
    })
    pending.current.add(p)
    void Promise.resolve(p).finally(() => pending.current.delete(p))
  }
  function pick(oi: number) {
    if (submitting) return
    const q = qs[i]
    setAnswers((a) => ({ ...a, [q.id]: oi })); save(q.id, oi)
  }
  function clear() {
    const q = qs[i]
    setAnswers((a) => { const n = { ...a }; delete n[q.id]; return n }); save(q.id, null)
  }
  async function askSubmit() {
    const un = qs.length - Object.keys(answers).length
    const ok = await confirm({
      message: un > 0 ? `Keni ${un} pyetje pa përgjigje. Ta dorëzoni provimin?` : "Ta dorëzoni provimin? Pas dorëzimit nuk mund të ndryshoni përgjigjet.",
      okText: "Dorëzo",
    })
    if (ok) void submit(false)
  }

  const q = qs[i]
  const sel = answers[q.id]
  const mm = String(Math.floor(left / 60)).padStart(2, "0")
  const ss = String(left % 60).padStart(2, "0")
  const wmText = `${profile?.full_name} · ${profile?.email} · ${ex.attempt_id.slice(0, 8)}`
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='360' height='200'><text x='20' y='110' font-size='15' fill='rgba(31,63,148,0.10)' transform='rotate(-22 180 100)' font-family='sans-serif'>${wmText.replace(/[<>&'"]/g, "")}</text></svg>`

  if (submitting) return <PageLoading />

  return (
    <div className="select-none">
      <div className="pointer-events-none fixed inset-0 z-30 print:hidden" style={{ backgroundImage: `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")` }} aria-hidden />
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">Pyetja {i + 1} / {qs.length}</h1>
        <Tag tone="blue">{q.topic}</Tag>
        {!official && <Tag tone="gold">Ushtrim</Tag>}
        <span className="flex-1" />
        <div className={cn("rounded-lg px-4 py-1.5 font-mono text-2xl font-bold tabular-nums", left < 300 ? "bg-destructive/10 text-destructive" : "bg-secondary text-primary")} role="timer" aria-live="off">{mm}:{ss}</div>
      </div>
      <Card className="mt-4">
        <CardContent className="space-y-2">
          <h3 className="text-lg leading-relaxed font-semibold">{q.body}</h3>
          <div role="radiogroup" aria-label="Alternativat">
            {q.options.map((o, oi) => (
              <button key={oi} type="button" role="radio" aria-checked={sel === oi} onClick={() => pick(oi)}
                className={cn("mt-2.5 block w-full rounded-lg border-[1.5px] px-4 py-3.5 text-left font-medium transition-colors",
                  sel === oi ? "border-primary bg-secondary font-semibold" : "border-border bg-white hover:border-primary")}>
                {"ABCD"[oi]}. {o}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-3">
            <Button variant="outline" disabled={i === 0} onClick={() => setI(i - 1)}>← Mbrapa</Button>
            <Button variant="outline" disabled={i === qs.length - 1} onClick={() => setI(i + 1)}>Para →</Button>
            <Button variant="outline" size="sm" onClick={() => setFlags((f) => { const n = new Set(f); if (n.has(q.id)) n.delete(q.id); else n.add(q.id); return n })}>
              <Flag /> {flags.has(q.id) ? "Hiq shenjën" : "Shëno për rishikim"}
            </Button>
            {sel != null && <Button variant="ghost" size="sm" onClick={clear}>Pastro përgjigjen</Button>}
            <span className="flex-1" />
            <Button onClick={() => void askSubmit()}>Dorëzo provimin</Button>
          </div>
        </CardContent>
      </Card>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {qs.map((x, idx) => (
          <button key={x.id} type="button" onClick={() => setI(idx)} aria-label={`Pyetja ${idx + 1}`}
            className={cn("relative flex size-9 items-center justify-center rounded-lg border-[1.5px] text-sm font-semibold",
              answers[x.id] != null ? "border-primary bg-primary text-primary-foreground" : "border-border bg-white",
              idx === i && "outline-[3px] outline-gold outline-offset-1")}>
            {idx + 1}
            {flags.has(x.id) && <Flag className="absolute -top-2 -right-1 size-3.5 fill-destructive text-destructive" />}
          </button>
        ))}
      </div>
      <p className="mt-2 text-sm text-muted-foreground">Të përgjigjura: {Object.keys(answers).length} / {qs.length}. Përgjigjet ruhen automatikisht.</p>
    </div>
  )
}
