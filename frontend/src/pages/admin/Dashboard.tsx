import { Link } from "react-router-dom"
import { ErrorBox, Notice, PageHeader, PageLoading, Stat, useAsync } from "@/components/app/bits"
import { rpc } from "@/lib/api"

interface Stats {
  teachers: number; admins: number; lessons: number; questions_exam: number; questions_practice: number
  official_attempts: number; official_passed: number; certificates: number; flagged_attempts: number
  open_sessions: number; pending_verifications: number
}

export function DashboardPage() {
  const { data: s, loading, error, reload } = useAsync(() => rpc<Stats>("admin_stats"), [])
  if (loading) return <PageLoading />
  if (error || !s) return <ErrorBox error={error ?? "Gabim"} onRetry={reload} />
  const rate = s.official_attempts ? Math.round((s.official_passed / s.official_attempts) * 100) : 0
  const tiles: [string, string | number, "gold" | "blue"][] = [
    ["Kandidatë", s.teachers, "gold"], ["Administratorë", s.admins, "blue"], ["Mësime", s.lessons, "gold"],
    ["Pyetje provimi", s.questions_exam, "blue"], ["Pyetje ushtrimi", s.questions_practice, "gold"], ["Provime zyrtare", s.official_attempts, "blue"],
    ["Përqindja e kalimit", `${rate}%`, "gold"], ["Certifikata aktive", s.certificates, "blue"], ["Sesione të hapura", s.open_sessions, "gold"],
  ]
  return (
    <>
      <PageHeader title="Paneli i institucionit" sub="Pasqyra e sistemit në kohë reale." />
      {s.pending_verifications > 0 && <Notice><b>{s.pending_verifications}</b> dosje presin verifikim. <Link className="underline" to="/a/users">Hap përdoruesit →</Link></Notice>}
      {s.flagged_attempts > 0 && <Notice><b>{s.flagged_attempts}</b> provime zyrtare kanë sinjalizime sigurie (3+ ngjarje). <Link className="underline" to="/a/attempts">Shqyrto →</Link></Notice>}
      {s.questions_exam < 100 && <Notice>Banka e provimit ka {s.questions_exam} pyetje. Për siguri më të lartë rekomandohen 300+ (më shumë pyetje = më pak përsëritje mes kandidatëve). <Link className="underline" to="/a/questions">Shto pyetje →</Link></Notice>}
      {s.questions_exam >= 100 && s.questions_exam < 300 && <Notice>Banka e provimit ka {s.questions_exam} pyetje. Rekomandohen 300+ për të ulur përsëritjen mes kandidatëve. <Link className="underline" to="/a/questions">Shto pyetje →</Link></Notice>}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {tiles.map(([l, v, a]) => <Stat key={l} label={l} value={v} accent={a} />)}
      </div>
    </>
  )
}
