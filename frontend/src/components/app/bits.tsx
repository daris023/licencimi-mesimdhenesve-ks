import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"
import { Loader2 } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Card, CardContent } from "@/components/ui/card"
import { cleanErr } from "@/lib/api"
import { cn } from "@/lib/utils"

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn("size-5 animate-spin text-muted-foreground", className)} aria-label="Duke u ngarkuar" />
}

export function PageLoading() {
  return <div className="flex justify-center py-20"><Spinner className="size-7" /></div>
}

export function PageHeader({ title, sub, actions }: { title: string; sub?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-start gap-3">
      <div className="min-w-0 flex-1">
        <h1 className="text-3xl font-bold text-foreground">{title}</h1>
        {sub && <p className="mt-1 max-w-[70ch] text-muted-foreground">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

export function Stat({ label, value, accent }: { label: string; value: ReactNode; accent?: "gold" | "blue" }) {
  return (
    <Card className={cn("border-l-4", accent === "blue" ? "border-l-primary" : "border-l-gold")}>
      <CardContent>
        <div className="font-heading text-3xl font-bold text-primary">{value}</div>
        <div className="mt-1 text-sm text-muted-foreground">{label}</div>
      </CardContent>
    </Card>
  )
}

export function Notice({ tone = "warn", children, title }: { tone?: "warn" | "ok" | "err"; title?: string; children: ReactNode }) {
  const cls = tone === "ok" ? "border-success bg-success-soft" : tone === "err" ? "border-destructive bg-destructive/10" : "border-gold bg-warning-soft"
  return (
    <Alert className={cn("mb-4 border-l-4", cls)}>
      {title && <AlertTitle>{title}</AlertTitle>}
      <AlertDescription className="text-foreground">{children}</AlertDescription>
    </Alert>
  )
}

export function ErrorBox({ error, onRetry }: { error: string; onRetry?: () => void }) {
  return (
    <Card>
      <CardContent className="space-y-3">
        <h2 className="text-xl font-semibold">Ndodhi një gabim</h2>
        <Notice tone="err">{error}</Notice>
        {onRetry && <button className="text-sm underline" onClick={onRetry}>Provo përsëri</button>}
      </CardContent>
    </Card>
  )
}

/** Ngarkon të dhëna asinkrone; injoron përgjigjet e vjetra kur parametrat ndryshojnë. */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [state, setState] = useState<{ data: T | null; loading: boolean; error: string | null }>({ data: null, loading: true, error: null })
  const token = useRef(0)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(() => {
    const t = ++token.current
    setState((s) => ({ ...s, loading: true, error: null }))
    fn().then(
      (data) => { if (t === token.current) setState({ data, loading: false, error: null }) },
      (e) => { if (t === token.current) setState({ data: null, loading: false, error: cleanErr(e) }) },
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  useEffect(() => { run() }, [run])
  return { ...state, reload: run }
}

export function Tag({ tone = "gold", children }: { tone?: "gold" | "ok" | "bad" | "blue" | "warn"; children: ReactNode }) {
  const cls = {
    gold: "bg-gold-soft text-amber-900",
    ok: "bg-success-soft text-success",
    bad: "bg-destructive/10 text-destructive",
    blue: "bg-secondary text-secondary-foreground",
    warn: "bg-warning-soft text-amber-900",
  }[tone]
  return <span className={cn("inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold whitespace-nowrap", cls)}>{children}</span>
}
