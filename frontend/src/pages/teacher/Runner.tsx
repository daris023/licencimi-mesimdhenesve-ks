import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { toast } from "sonner"
import { ArrowLeft, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { ErrorBox, PageLoading, useAsync } from "@/components/app/bits"
import { useConfirm } from "@/components/app/confirm"
import { QuestionImage } from "@/components/app/QuestionImage"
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

/** Një pyetje në ekran. Në provimin zyrtar serveri jep vetëm pyetjen aktuale dhe mban kohën e saj. */
function Runner({ ex: initial }: { ex: ActiveAttempt }) {
  const nav = useNavigate()
  const confirm = useConfirm()
  const { profile } = useAuth()
  const [ex, setEx] = useState(initial)
  const official = ex.mode === "official"
  const qs = ex.questions
  // ushtrimi vazhdon nga pyetja e parë pa përgjigje
  const [pi, setPi] = useState(() => {
    const n = initial.questions.findIndex((x) => initial.answers?.[x.id] == null)
    return n < 0 ? initial.questions.length - 1 : n
  })
  const q = qs[official ? 0 : pi]
  const number = official ? ex.index + 1 : pi + 1
  const [answers, setAnswers] = useState<Record<string, number>>({ ...(initial.answers ?? {}) })
  const [left, setLeft] = useState(0)
  const [qLeft, setQLeft] = useState<number | null>(null)
  const [qTotal, setQTotal] = useState(0)
  const [strikes, setStrikes] = useState(ex.strikes ?? 0)
  const [hidden, setHidden] = useState(false)
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const doneRef = useRef(false)
  const saving = useRef<PromiseLike<unknown>>(Promise.resolve())
  const offset = useMemo(() => new Date(ex.server_now).getTime() - Date.now(), [ex.server_now])
  const deadline = useMemo(() => new Date(ex.deadline_at).getTime(), [ex.deadline_at])

  const finish = useCallback(() => {
    doneRef.current = true
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
    nav(`/result/${ex.attempt_id}`, { replace: true })
  }, [ex.attempt_id, nav])

  const log = useCallback((kind: Kind) => {
    if (!official || doneRef.current) return
    void supabase.rpc("log_integrity_event", { p_attempt: ex.attempt_id, p_kind: kind }).then(({ data }) => {
      const r = data as { strikes: number; max: number; terminated: boolean } | null
      if (!r || doneRef.current) return
      setStrikes(r.strikes)
      if (r.terminated) finish()
    })
  }, [official, ex.attempt_id, finish])

  const run = useCallback(async (fn: () => Promise<void>) => {
    if (busyRef.current || doneRef.current) return
    busyRef.current = true; setBusy(true)
    try { await saving.current; await fn() } catch (e) { toast.error(cleanErr(e)) }
    finally { busyRef.current = false; setBusy(false) }
  }, [])

  const submit = useCallback((auto: boolean) => run(async () => {
    await rpc("submit_attempt", { p_attempt: ex.attempt_id })
    if (auto) toast("Koha mbaroi. Provimi u dorëzua automatikisht.")
    finish()
  }), [run, ex.attempt_id, finish])

  const advance = useCallback(() => run(async () => {
    const next = await rpc<ActiveAttempt>("next_question", { p_attempt: ex.attempt_id, p_index: ex.index })
    if (next.status !== "in_progress") return finish()
    setAnswers(next.answers ?? {}); setQTotal(0); setEx(next)
  }), [run, ex.attempt_id, ex.index, finish])

  // Numëruesit (koha llogaritet sipas serverit)
  useEffect(() => {
    const qEnd = ex.question_deadline ? new Date(ex.question_deadline).getTime() : null
    const tick = () => {
      const now = Date.now() + offset
      const s = Math.max(0, Math.floor((deadline - now) / 1000))
      setLeft(s)
      if (s <= 0) return void submit(true)
      if (qEnd == null) return setQLeft(null)
      const r = Math.max(0, Math.ceil((qEnd - now) / 1000))
      setQLeft(r); setQTotal((t) => Math.max(t, r))
      if (r <= 0) void advance()
    }
    tick()
    const t = setInterval(tick, 500)
    return () => clearInterval(t)
  }, [deadline, offset, ex.question_deadline, submit, advance])

  // Mbrojtjet dhe regjistrimi i ngjarjeve
  useEffect(() => {
    document.body.classList.add("inexam")
    const leave = () => { if (official) setHidden(true) }
    const onVis = () => { if (document.hidden) { leave(); log("visibility_hidden") } }
    const onBlur = () => { leave(); log("blur") }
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
  }, [log, official])

  const sel = q ? answers[q.id] : undefined
  const last = number >= ex.total

  const pick = useCallback((oi: number) => {
    if (!q || busyRef.current || doneRef.current) return
    setAnswers((a) => ({ ...a, [q.id]: oi }))
    saving.current = supabase.rpc("save_answer", { p_attempt: ex.attempt_id, p_question: q.id, p_choice: oi }).then(({ error }) => {
      if (error) toast.error("Përgjigja nuk u ruajt: " + cleanErr(error))
    })
  }, [q, ex.attempt_id])

  async function primary() {
    if (!q) return
    if (official) {
      if (sel == null && !(await confirm({ message: "Të kalohet pyetja pa përgjigje? Nuk mund të ktheheni te ajo.", okText: "Kalo" }))) return
      return void advance()
    }
    if (!last) return setPi(pi + 1)
    const un = ex.total - Object.keys(answers).length
    if (await confirm({ message: un > 0 ? `Keni ${un} pyetje pa përgjigje. Ta dorëzoni?` : "Ta dorëzoni? Pas dorëzimit shihni rezultatin.", okText: "Dorëzo" })) void submit(false)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || hidden || document.querySelector('[role="alertdialog"]')) return
      const n = ["1", "2", "3", "4"].indexOf(e.key), l = ["a", "b", "c", "d"].indexOf(e.key.toLowerCase())
      if (n >= 0 || l >= 0) pick(n >= 0 ? n : l)
      else if (e.key === "Enter" && !(e.target instanceof HTMLButtonElement)) void primary()
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  })

  const clock = (n: number) => `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`
  const wmText = `${profile?.full_name} · ${profile?.email} · ${ex.attempt_id.slice(0, 8)}`
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='360' height='200'><text x='20' y='110' font-size='15' fill='rgba(31,63,148,0.10)' transform='rotate(-22 180 100)' font-family='sans-serif'>${wmText.replace(/[<>&'"]/g, "")}</text></svg>`

  if (!q) return <PageLoading />

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-card select-none">
      <div className="pointer-events-none fixed inset-0 z-10 print:hidden" style={{ backgroundImage: `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")` }} aria-hidden />

      <header className="mx-auto w-full max-w-2xl px-5 pt-4">
        <div className="flex items-center gap-3">
          {!official && <Button variant="ghost" size="icon" aria-label="Mbyll ushtrimin" onClick={() => nav("/practice")}><X /></Button>}
          <div className="h-4 flex-1 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="Përparimi" aria-valuemin={0} aria-valuemax={ex.total} aria-valuenow={number - 1}>
            <div className="h-full rounded-full bg-success transition-[width] duration-500 ease-out" style={{ width: `${((number - 1) / ex.total) * 100}%` }} />
          </div>
          <div className={cn("font-mono text-sm font-bold tabular-nums", left < 300 ? "text-destructive" : "text-muted-foreground")} role="timer" aria-label="Koha e mbetur e provimit">{clock(left)}</div>
        </div>
        <p className="mt-2 flex justify-between gap-3 text-sm text-muted-foreground">
          <span>Pyetja {number} nga {ex.total} · {q.topic}</span>
          {official && ex.max_violations > 0 && strikes > 0 && <b className="text-destructive">Dalje: {strikes}/{ex.max_violations}</b>}
        </p>
        {qLeft != null && (
          <div className="mt-2 flex items-center gap-3">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
              <div className={cn("h-full rounded-full transition-[width] duration-500 ease-linear", qLeft <= 10 ? "bg-destructive" : "bg-gold")} style={{ width: `${qTotal ? Math.min(100, (qLeft / qTotal) * 100) : 0}%` }} />
            </div>
            <span className={cn("w-12 text-right font-mono text-sm font-bold tabular-nums", qLeft <= 10 ? "text-destructive" : "text-foreground")}>{qLeft}s</span>
          </div>
        )}
      </header>

      <main className="min-h-0 flex-1 overflow-y-auto px-5 py-6">
        <div key={q.id} className="mx-auto w-full max-w-2xl animate-in fade-in slide-in-from-right-4 duration-300 motion-reduce:animate-none">
          <h1 className="text-2xl leading-snug font-bold sm:text-3xl">{q.body}</h1>
          {q.image && <QuestionImage path={q.image} className="mt-4" />}
          <div role="group" aria-label="Alternativat" className="mt-6 space-y-3">
            {q.options.map((o, oi) => {
              const state = sel === oi ? "sel" : "idle"
              return (
                <button key={oi} type="button" aria-pressed={sel === oi} onClick={() => pick(oi)}
                  className={cn("flex w-full items-center gap-3 rounded-2xl border-2 border-b-[5px] px-4 py-4 text-left text-base font-semibold transition active:translate-y-[3px] active:border-b-2",
                    state === "idle" && "border-border bg-card hover:bg-muted",
                    state === "sel" && "border-primary bg-secondary text-primary")}>
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border-2 border-current text-sm">{"ABCD"[oi]}</span>
                  <span>{o}</span>
                </button>
              )
            })}
          </div>
        </div>
      </main>

      <footer className="border-t-2 px-5 py-4">
        <div className="mx-auto flex w-full max-w-2xl items-center gap-3">
          {!official && pi > 0 && <Button variant="outline" className="h-12 rounded-2xl px-5 text-base font-bold" onClick={() => setPi(pi - 1)}><ArrowLeft /> Mbrapa</Button>}
          <Button className="h-12 flex-1 rounded-2xl px-10 text-base font-bold sm:ml-auto sm:max-w-64" variant={sel == null && !last ? "outline" : "default"}
            disabled={busy} onClick={() => void primary()}>
            {last ? "Dorëzo provimin" : sel == null ? "Kalo" : "Vazhdo"}
          </Button>
        </div>
      </footer>

      {hidden && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-card p-6 text-center" role="alertdialog" aria-label="Dolët nga provimi">
          <h2 className="text-2xl font-bold">Dolët nga dritarja e provimit</h2>
          <p className="max-w-md text-muted-foreground">
            {ex.max_violations > 0 ? `Dalje ${strikes} nga ${ex.max_violations}. Në të fundit provimi mbyllet si i pakaluar.` : "Kjo dalje u regjistrua."} Koha vazhdon të ecë.
          </p>
          <Button className="h-12 rounded-2xl px-10 text-base font-bold" onClick={() => { setHidden(false); void document.documentElement.requestFullscreen?.().catch(() => {}) }}>Kthehu te provimi</Button>
        </div>
      )}
    </div>
  )
}
