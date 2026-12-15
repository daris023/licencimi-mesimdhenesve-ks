import { useEffect } from "react"
import { NavLink, Outlet, Link, useLocation } from "react-router-dom"
import { Button } from "@/components/ui/button"
import { LOGO_URL, LOGO_WIDE, SITE_NAME } from "@/config"
import { useAuth } from "@/auth/AuthProvider"
import { cn } from "@/lib/utils"

const TEACHER_NAV: [string, string][] = [["/", "Ballina"], ["/lessons", "Mësimet"], ["/practice", "Ushtrim"], ["/exam", "Provimi"], ["/certs", "Certifikata"], ["/profile", "Profili"]]
const ADMIN_NAV: [string, string][] = [["/a", "Pasqyra"], ["/a/users", "Përdorues"], ["/a/lessons", "Mësime"], ["/a/questions", "Pyetje"], ["/a/sessions", "Sesione"], ["/a/attempts", "Përpjekje"], ["/a/certs", "Certifikata"], ["/a/config", "Cilësime"], ["/a/audit", "Regjistri"], ["/profile", "Llogaria"]]

function roleLabel(r: string) { return r === "super_admin" ? "Super-administrator" : r === "admin" ? "Administrator" : "Kandidat" }

export function AppShell() {
  const { profile, isAdmin, isSuper, signOut } = useAuth()
  const adminNav = isSuper ? [...ADMIN_NAV, ["/a/admins", "Administratorët"] as [string, string]] : ADMIN_NAV
  const nav = isAdmin ? adminNav : TEACHER_NAV
  const { pathname } = useLocation()
  // në telefon menyja rrëshqet anash: sill lidhjen aktive brenda pamjes
  useEffect(() => {
    document.querySelector('nav [aria-current="page"]')?.scrollIntoView({ block: "nearest", inline: "nearest" })
  }, [pathname])
  const linkCls = (active: boolean, side: boolean) => cn(
    "rounded-md px-3 py-2 text-sm font-semibold whitespace-nowrap transition-colors",
    side ? "block" : "",
    active
      ? side ? "bg-primary text-primary-foreground" : "bg-white text-primary"
      : side ? "text-foreground hover:bg-secondary" : "text-blue-100 hover:bg-white/15 hover:text-white",
  )

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b-4 border-gold bg-primary text-primary-foreground">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-2 sm:px-6 sm:py-2.5">
          <Link to={isAdmin ? "/a" : "/"} className="mr-auto flex items-center gap-3 font-heading text-lg font-bold text-white no-underline">
            {LOGO_WIDE
              ? <img src={LOGO_URL} alt={SITE_NAME} className="h-9 w-auto sm:h-11" />
              : <><img src={LOGO_URL} alt="" className="size-9 rounded-lg bg-white" />{SITE_NAME}</>}
          </Link>
          {!isAdmin && (
            <nav className="order-last -mx-1 flex w-full gap-0.5 overflow-x-auto p-1 [scrollbar-width:none] lg:order-none lg:mx-0 lg:w-auto" aria-label="Menyja kryesore">
              {nav.map(([to, label]) => (
                <NavLink key={to} to={to} end={to === "/"} className={({ isActive }) => linkCls(isActive, false)}>{label}</NavLink>
              ))}
            </nav>
          )}
          <span className="hidden text-sm text-blue-100 sm:inline">{profile?.full_name || profile?.email} · {roleLabel(profile?.role ?? "teacher")}</span>
          <Button variant="outline" size="sm" className="border-white/50 bg-transparent text-white hover:bg-white/15 hover:text-white" onClick={() => void signOut()}>Dil</Button>
        </div>
      </header>

      {isAdmin ? (
        <div className="mx-auto grid max-w-[1400px] md:grid-cols-[232px_minmax(0,1fr)]">
          <nav aria-label="Menyja kryesore" className="flex gap-1 overflow-x-auto border-b bg-card p-2 md:sticky md:top-[68px] md:block md:h-[calc(100vh-68px)] md:self-start md:overflow-y-auto md:border-r md:border-b-0 md:p-3">
            {nav.map(([to, label]) => (
              <NavLink key={to} to={to} end={to === "/a"} className={({ isActive }) => cn(linkCls(isActive, true), "md:mb-0.5")}>{label}</NavLink>
            ))}
          </nav>
          <main className="min-w-0 px-5 py-8 md:px-8"><Outlet /></main>
        </div>
      ) : (
        <main className="mx-auto max-w-[1100px] px-5 py-8"><Outlet /></main>
      )}
      <footer className="px-4 py-6 text-center text-xs text-muted-foreground">{SITE_NAME}</footer>
    </div>
  )
}
