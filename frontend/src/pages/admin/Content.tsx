import { useState } from "react"
import { toast } from "sonner"
import { FileText, Plus } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { ErrorBox, PageHeader, PageLoading, useAsync } from "@/components/app/bits"
import { useConfirm } from "@/components/app/confirm"
import { FormDialog, type Values } from "@/components/app/FormDialog"
import { cleanErr, q, signedUrls } from "@/lib/api"
import { supabase } from "@/lib/supabase"
import type { Lesson, LessonFile, Topic } from "@/lib/types"

const OK_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"]
const MAX_BYTES = 10 * 1024 * 1024
const safeName = (n: string) => n.normalize("NFKD").replace(/[^\w.-]+/g, "_").slice(-80)
const bucket = () => supabase.storage.from("lesson-files")

type Dlg =
  | null
  | { kind: "topic"; t?: Topic }
  | { kind: "lesson"; l?: Lesson }
  | { kind: "files"; l: Lesson }
  | { kind: "cover"; t: Topic }

export function LessonsAdminPage() {
  const confirm = useConfirm()
  const [dlg, setDlg] = useState<Dlg>(null)
  const { data, loading, error, reload } = useAsync(async () => {
    const [topics, lessons] = await Promise.all([
      q<Topic[]>(supabase.from("topics").select("*").order("sort_order")),
      q<Lesson[]>(supabase.from("lessons").select("id,topic_id,title,minutes,sort_order,published,body").order("sort_order")),
    ])
    return { topics, lessons }
  }, [])
  if (loading) return <PageLoading />
  if (error || !data) return <ErrorBox error={error ?? "Gabim"} onRetry={reload} />
  const { topics, lessons } = data

  async function delLesson(l: Lesson) {
    if (!(await confirm({ message: `Të fshihet mësimi "${l.title}"? Veprimi nuk kthehet.`, okText: "Fshi", danger: true }))) return
    try { await q(supabase.from("lessons").delete().eq("id", l.id)); reload() } catch (e) { toast.error(cleanErr(e)) }
  }

  return (
    <>
      <PageHeader title="Mësimet dhe temat" sub="Shtoni, ndryshoni ose fshihni materialet e studimit, me foto dhe PDF."
        actions={<><Button variant="outline" onClick={() => setDlg({ kind: "topic" })}><Plus /> Temë</Button><Button onClick={() => setDlg({ kind: "lesson" })}><Plus /> Mësim</Button></>} />
      <div className="space-y-4">
        {topics.map((t) => (
          <Card key={t.id}>
            <CardContent className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="flex-1 text-xl font-semibold">{t.name}</h2>
                <Button size="sm" variant="outline" onClick={() => setDlg({ kind: "cover", t })}>{t.image_path ? "Ndrysho foton" : "Shto foto"}</Button>
                <Button size="sm" variant="outline" onClick={() => setDlg({ kind: "topic", t })}>Ndrysho temën</Button>
              </div>
              {lessons.filter((l) => l.topic_id === t.id).map((l) => (
                <div key={l.id} className="flex flex-wrap items-center gap-2 border-t py-2">
                  <div className="min-w-0 flex-1">
                    <b>{l.title}</b> {!l.published && <Badge variant="secondary">draft</Badge>}
                    <div className="text-xs text-muted-foreground">{l.minutes} min · renditja {l.sort_order}</div>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => setDlg({ kind: "files", l })}>Foto / PDF</Button>
                  <Button size="sm" variant="outline" onClick={() => setDlg({ kind: "lesson", l })}>Ndrysho</Button>
                  <Button size="sm" variant="destructive" onClick={() => void delLesson(l)}>Fshi</Button>
                </div>
              ))}
              {lessons.filter((l) => l.topic_id === t.id).length === 0 && <p className="border-t pt-2 text-sm text-muted-foreground">Asnjë mësim.</p>}
            </CardContent>
          </Card>
        ))}
      </div>

      {dlg?.kind === "topic" && (
        <FormDialog open title={dlg.t ? "Ndrysho temën" : "Temë e re"} onOpenChange={(o) => !o && setDlg(null)}
          fields={[{ name: "name", label: "Emri", required: true }, { name: "sort_order", label: "Renditja", type: "number", min: 0 }]}
          initial={{ name: dlg.t?.name ?? "", sort_order: dlg.t?.sort_order ?? 99 }}
          onSubmit={async (v: Values) => {
            if (dlg.t) await q(supabase.from("topics").update({ name: v.name, sort_order: v.sort_order ?? 99 }).eq("id", dlg.t.id))
            else await q(supabase.from("topics").insert({ slug: "t" + Date.now().toString(36), name: v.name, sort_order: v.sort_order ?? 99 }))
            reload()
          }} />
      )}
      {dlg?.kind === "lesson" && (
        <FormDialog open title={dlg.l ? "Ndrysho mësimin" : "Mësim i ri"} onOpenChange={(o) => !o && setDlg(null)}
          fields={[
            { name: "topic_id", label: "Tema", type: "select", options: topics.map((t) => [t.id, t.name]), required: true },
            { name: "title", label: "Titulli", required: true },
            { name: "minutes", label: "Minuta lexim", type: "number", min: 1, max: 240 },
            { name: "sort_order", label: "Renditja", type: "number", min: 0 },
            { name: "body", label: "Teksti i mësimit", type: "textarea", rows: 12, required: true },
            { name: "published", label: "I publikuar (i dukshëm për kandidatët)", type: "checkbox" },
          ]}
          initial={{ topic_id: dlg.l?.topic_id ?? topics[0]?.id ?? "", title: dlg.l?.title ?? "", minutes: dlg.l?.minutes ?? 10, sort_order: dlg.l?.sort_order ?? 99, body: dlg.l?.body ?? "", published: dlg.l?.published ?? true }}
          onSubmit={async (v: Values) => {
            const row = { topic_id: v.topic_id, title: v.title, body: v.body, minutes: v.minutes || 10, sort_order: v.sort_order ?? 99, published: v.published, updated_at: new Date().toISOString() }
            if (dlg.l) await q(supabase.from("lessons").update(row).eq("id", dlg.l.id)); else await q(supabase.from("lessons").insert(row))
            reload()
          }} />
      )}
      {dlg?.kind === "files" && <FilesDialog lesson={dlg.l} onClose={() => setDlg(null)} />}
      {dlg?.kind === "cover" && <CoverDialog topic={dlg.t} onClose={() => setDlg(null)} onDone={reload} />}
    </>
  )
}

function FilesDialog({ lesson, onClose }: { lesson: Lesson; onClose: () => void }) {
  const confirm = useConfirm()
  const [busy, setBusy] = useState(false)
  const { data, loading, reload } = useAsync(async () => {
    const files = await q<LessonFile[]>(supabase.from("lesson_files").select("*").eq("lesson_id", lesson.id).order("created_at"))
    const urls = await signedUrls(files.map((f) => f.path))
    return { files, urls }
  }, [lesson.id])

  async function upload(list: FileList | null) {
    const files = Array.from(list ?? [])
    if (!files.length) return toast.error("Zgjidhni të paktën një skedar.")
    setBusy(true); let n = 0
    try {
      for (const f of files) {
        if (!OK_TYPES.includes(f.type)) { toast.error(`${f.name}: formati nuk lejohet.`); continue }
        if (f.size > MAX_BYTES) { toast.error(`${f.name}: më i madh se 10 MB.`); continue }
        const path = `lessons/${lesson.id}/${Date.now()}-${safeName(f.name)}`
        const up = await bucket().upload(path, f, { contentType: f.type, upsert: false })
        if (up.error) throw up.error
        await q(supabase.from("lesson_files").insert({ lesson_id: lesson.id, path, name: f.name.slice(0, 120), kind: f.type === "application/pdf" ? "pdf" : "image", size: f.size }))
        n++
      }
      if (n) toast.success(`${n} skedar u ngarkua.`)
      reload()
    } catch (e) { toast.error(cleanErr(e)) } finally { setBusy(false) }
  }
  async function del(f: LessonFile) {
    if (!(await confirm({ message: "Të fshihet ky skedar?", okText: "Fshi", danger: true }))) return
    try {
      await q(supabase.from("lesson_files").delete().eq("id", f.id))
      await bucket().remove([f.path]); reload()
    } catch (e) { toast.error(cleanErr(e)) }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="font-heading text-xl">Foto dhe PDF: {lesson.title}</DialogTitle>
          <DialogDescription>JPG, PNG, WebP ose PDF, deri 10 MB secila. Kandidatët i shohin pas tekstit të mësimit.</DialogDescription>
        </DialogHeader>
        {loading ? <PageLoading /> : (
          <div className="grid gap-3 sm:grid-cols-2">
            {data?.files.map((f) => (
              <div key={f.id} className="rounded-lg border p-3">
                {f.kind === "image" && data.urls[f.path]
                  ? <img src={data.urls[f.path]} alt="" className="mb-2 max-h-36 rounded" />
                  : <FileText className="mb-2 size-9 text-muted-foreground" />}
                <div className="mb-2 text-xs break-all text-muted-foreground">{f.name} · {Math.max(1, Math.round(f.size / 1024))} KB</div>
                <Button size="sm" variant="destructive" onClick={() => void del(f)}>Fshi</Button>
              </div>
            ))}
            {data?.files.length === 0 && <p className="text-sm text-muted-foreground">Asnjë skedar ende.</p>}
          </div>
        )}
        <Input type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf" disabled={busy}
          onChange={(e) => { void upload(e.target.files); e.target.value = "" }} />
        <div className="flex justify-end"><Button variant="outline" onClick={onClose}>Mbyll</Button></div>
      </DialogContent>
    </Dialog>
  )
}

function CoverDialog({ topic, onClose, onDone }: { topic: Topic; onClose: () => void; onDone: () => void }) {
  const [busy, setBusy] = useState(false)
  const { data: urls } = useAsync(() => signedUrls([topic.image_path]), [topic.id])
  async function save(f: File | undefined) {
    if (!f) return
    if (!["image/jpeg", "image/png", "image/webp"].includes(f.type)) return toast.error("Lejohen vetëm JPG, PNG, WebP.")
    if (f.size > MAX_BYTES) return toast.error("Foto është më e madhe se 10 MB.")
    const ext = f.type === "image/png" ? "png" : f.type === "image/webp" ? "webp" : "jpg"
    const path = `topics/${topic.id}/cover-${Date.now()}.${ext}`
    setBusy(true)
    try {
      const up = await bucket().upload(path, f, { contentType: f.type, upsert: false })
      if (up.error) throw up.error
      await q(supabase.from("topics").update({ image_path: path }).eq("id", topic.id))
      if (topic.image_path) await bucket().remove([topic.image_path])
      toast.success("Foto u ruajt."); onDone(); onClose()
    } catch (e) { toast.error(cleanErr(e)) } finally { setBusy(false) }
  }
  async function remove() {
    try {
      await q(supabase.from("topics").update({ image_path: null }).eq("id", topic.id))
      if (topic.image_path) await bucket().remove([topic.image_path])
      onDone(); onClose()
    } catch (e) { toast.error(cleanErr(e)) }
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-heading text-xl">Foto e temës: {topic.name}</DialogTitle>
          <DialogDescription>Shfaqet si kopertinë e temës te biblioteka e kandidatëve. JPG, PNG ose WebP, deri 10 MB.</DialogDescription>
        </DialogHeader>
        {topic.image_path && urls?.[topic.image_path] && <img src={urls[topic.image_path]} alt="" className="max-h-52 rounded-lg" />}
        <Input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={(e) => void save(e.target.files?.[0])} />
        <div className="flex justify-between">
          {topic.image_path ? <Button variant="destructive" onClick={() => void remove()}>Hiq foton</Button> : <span />}
          <Button variant="outline" onClick={onClose}>Mbyll</Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
