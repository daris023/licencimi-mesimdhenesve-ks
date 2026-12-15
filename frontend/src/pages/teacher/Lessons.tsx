import { Link, useParams } from "react-router-dom"
import { toast } from "sonner"
import { ArrowLeft, Check, FileText } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { ErrorBox, PageHeader, PageLoading, useAsync } from "@/components/app/bits"
import { useAuth } from "@/auth/AuthProvider"
import { cleanErr, q, signedUrls } from "@/lib/api"
import { supabase } from "@/lib/supabase"
import type { Lesson, LessonFile, Topic } from "@/lib/types"
import { cn } from "@/lib/utils"

export function LessonsPage() {
  const { profile } = useAuth()
  const uid = profile!.id
  const { data, loading, error, reload } = useAsync(async () => {
    const [topics, lessons, prog] = await Promise.all([
      q<Topic[]>(supabase.from("topics").select("*").order("sort_order")),
      q<Lesson[]>(supabase.from("lessons").select("id,topic_id,title,minutes,sort_order,published").eq("published", true).order("sort_order")),
      q<{ lesson_id: string }[]>(supabase.from("lesson_progress").select("lesson_id").eq("user_id", uid)),
    ])
    let covers: Record<string, string> = {}
    try { covers = await signedUrls(topics.map((t) => t.image_path)) } catch { /* fotot janë opsionale */ }
    return { topics, lessons, done: new Set(prog.map((p) => p.lesson_id)), covers }
  }, [uid])

  if (loading) return <PageLoading />
  if (error || !data) return <ErrorBox error={error ?? "Gabim"} onRetry={reload} />
  const { topics, lessons, done, covers } = data

  return (
    <>
      <PageHeader title="Biblioteka e Mësimit" sub="Materiali i studimit sipas temave të provimit." />
      <div className="grid gap-4 md:grid-cols-2">
        {topics.map((t) => {
          const ls = lessons.filter((l) => l.topic_id === t.id)
          if (!ls.length) return null
          const d = ls.filter((l) => done.has(l.id)).length
          return (
            <Card key={t.id} className="overflow-hidden">
              {t.image_path && covers[t.image_path] && <img src={covers[t.image_path]} alt="" className="-mt-4 h-32 w-full object-cover" />}
              <CardContent className="space-y-3">
                <div className="flex items-center gap-2">
                  <h2 className="flex-1 text-xl font-semibold">{t.name}</h2>
                  <span className={cn("rounded-md px-2 py-0.5 text-xs font-semibold", d === ls.length ? "bg-success-soft text-success" : "bg-gold-soft text-amber-900")}>{d}/{ls.length}</span>
                </div>
                <Progress value={Math.round((d / ls.length) * 100)} className="h-2" />
                <ul>
                  {ls.map((l) => (
                    <li key={l.id} className="flex items-start gap-3 border-t py-2.5">
                      <span className={cn("mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2", done.has(l.id) ? "border-success bg-success text-white" : "border-input")}>
                        {done.has(l.id) && <Check className="size-3" />}
                      </span>
                      <div>
                        <Link to={`/lesson/${l.id}`} className="font-semibold text-primary hover:underline">{l.title}</Link>
                        <div className="text-xs text-muted-foreground">{l.minutes} min</div>
                      </div>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )
        })}
      </div>
    </>
  )
}

export function LessonPage() {
  const { id = "" } = useParams()
  const { profile } = useAuth()
  const uid = profile!.id
  const { data, loading, error, reload } = useAsync(async () => {
    const [l, prog, files] = await Promise.all([
      q<Lesson & { topics: { name: string } | null }>(supabase.from("lessons").select("*, topics(name)").eq("id", id).single()),
      q<{ lesson_id: string }[]>(supabase.from("lesson_progress").select("lesson_id").eq("user_id", uid).eq("lesson_id", id)),
      q<LessonFile[]>(supabase.from("lesson_files").select("*").eq("lesson_id", id).order("created_at")),
    ])
    let urls: Record<string, string> = {}
    try { urls = await signedUrls(files.map((f) => f.path)) } catch { /* skedarët janë opsionalë */ }
    return { l, done: prog.length > 0, files, urls }
  }, [id, uid])

  async function toggle() {
    if (!data) return
    try {
      if (data.done) await q(supabase.from("lesson_progress").delete().eq("user_id", uid).eq("lesson_id", id))
      else await q(supabase.from("lesson_progress").insert({ user_id: uid, lesson_id: id }))
      reload()
    } catch (e) { toast.error(cleanErr(e)) }
  }

  if (loading) return <PageLoading />
  if (error || !data) return <ErrorBox error={error ?? "Gabim"} onRetry={reload} />
  const { l, done, files, urls } = data
  const imgs = files.filter((f) => f.kind === "image" && urls[f.path])
  const pdfs = files.filter((f) => f.kind === "pdf" && urls[f.path])

  return (
    <>
      <p className="mb-3 text-sm"><Link to="/lessons" className="text-primary hover:underline"><ArrowLeft className="mr-1 inline size-4" />Mësimet</Link></p>
      <PageHeader title={l.title} sub={`${l.topics?.name ?? ""} · ${l.minutes} min lexim`} />
      <Card>
        <CardContent className="space-y-5">
          <div className="max-w-[72ch] rounded-lg border bg-white p-5 font-heading text-[17px] leading-8 whitespace-pre-wrap">{l.body}</div>
          {imgs.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-2">
              {imgs.map((f) => (
                <a key={f.id} href={urls[f.path]} target="_blank" rel="noopener noreferrer">
                  <img src={urls[f.path]} alt={f.name} className="w-full rounded-lg border" />
                </a>
              ))}
            </div>
          )}
          {pdfs.length > 0 && (
            <div>
              <h3 className="mb-2 text-lg font-semibold">Materiale për shkarkim</h3>
              {pdfs.map((f) => (
                <div key={f.id} className="flex items-center gap-3 border-t py-2.5">
                  <FileText className="size-5 text-muted-foreground" />
                  <b className="flex-1 break-all">{f.name}</b>
                  <Button size="sm" asChild><a href={urls[f.path]} target="_blank" rel="noopener noreferrer">Hap PDF</a></Button>
                </div>
              ))}
            </div>
          )}
          <Button variant={done ? "outline" : "default"} onClick={() => void toggle()}>
            {done ? <><Check /> E përfunduar (kliko për ta hequr)</> : "Shëno si të përfunduar"}
          </Button>
        </CardContent>
      </Card>
    </>
  )
}
