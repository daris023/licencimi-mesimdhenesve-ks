import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react"
import type { Session } from "@supabase/supabase-js"
import { toast } from "sonner"
import { supabase } from "@/lib/supabase"
import type { Profile } from "@/lib/types"

interface Aal { current: string | null; next: string | null }
interface AuthCtx {
  loading: boolean
  session: Session | null
  profile: Profile | null
  aal: Aal
  recovery: boolean
  isAdmin: boolean
  isSuper: boolean
  refresh: () => Promise<void>
  signOut: () => Promise<void>
  clearRecovery: () => void
}

const Ctx = createContext<AuthCtx | null>(null)
const IDLE_MS = 30 * 60 * 1000

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true)
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [aal, setAal] = useState<Aal>({ current: null, next: null })
  const [recovery, setRecovery] = useState(false)

  const reset = useCallback(() => { setSession(null); setProfile(null); setAal({ current: null, next: null }) }, [])

  const load = useCallback(async () => {
    const { data: { session: s } } = await supabase.auth.getSession()
    if (!s) { reset(); setLoading(false); return }
    const [prof, mfa] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", s.user.id).single(),
      supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
    ])
    const p = prof.data as Profile | null
    if (prof.error || !p) {
      await supabase.auth.signOut(); reset(); setLoading(false)
      toast.error("Profili nuk u gjet. Kontaktoni administratorin.")
      return
    }
    if (!p.is_active) {
      await supabase.auth.signOut(); reset(); setLoading(false)
      toast.error("Llogaria juaj është çaktivizuar.")
      return
    }
    setSession(s); setProfile(p)
    setAal({ current: mfa.data?.currentLevel ?? null, next: mfa.data?.nextLevel ?? null })
    setLoading(false)
  }, [reset])

  useEffect(() => {
    void load()
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "TOKEN_REFRESHED") return
      if (event === "PASSWORD_RECOVERY") setRecovery(true)
      // shtyje jashtë callback-ut për të shmangur bllokimin e klientit Supabase
      setTimeout(() => { void load() }, 0)
    })
    return () => sub.subscription.unsubscribe()
  }, [load])

  const signOut = useCallback(async () => { await supabase.auth.signOut(); reset(); setRecovery(false) }, [reset])

  // Dalje automatike pas 30 min pasivitet për administratorët
  const isAdmin = !!profile && (profile.role === "admin" || profile.role === "super_admin")
  useEffect(() => {
    if (!isAdmin) return
    let last = Date.now()
    const bump = () => { last = Date.now() }
    const evs = ["click", "keydown", "mousemove", "touchstart"] as const
    evs.forEach((e) => window.addEventListener(e, bump, { passive: true }))
    const t = setInterval(() => {
      if (Date.now() - last > IDLE_MS) { toast("U çkyçët për shkak të pasivitetit."); void signOut() }
    }, 60_000)
    return () => { evs.forEach((e) => window.removeEventListener(e, bump)); clearInterval(t) }
  }, [isAdmin, signOut])

  const value = useMemo<AuthCtx>(() => ({
    loading, session, profile, aal, recovery, isAdmin,
    isSuper: profile?.role === "super_admin",
    refresh: load, signOut, clearRecovery: () => setRecovery(false),
  }), [loading, session, profile, aal, recovery, isAdmin, load, signOut])

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthCtx {
  const v = useContext(Ctx)
  if (!v) throw new Error("useAuth jashtë AuthProvider")
  return v
}
