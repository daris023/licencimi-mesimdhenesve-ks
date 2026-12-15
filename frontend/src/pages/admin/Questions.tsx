import { ChevronLeft, ChevronRight, Plus } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ErrorBox, PageHeader, PageLoading, Tag, useAsync } from "@/components/app/bits"
import { useConfirm } from "@/components/app/confirm"
import { FormDialog, type Values } from "@/components/app/FormDialog"
import { cleanErr, q, rpc } from "@/lib/api"
import { supabase } from "@/lib/supabase"
import type { Topic } from "@/lib/types"

interface QRow {
  id: string; topic_id: string; topic: string; body: string; options: string[]; pool: "exam" | "practice"; active: boolean
  image_path: string | null; correct_index: number | null; explanation: string | null; exposure_count: number; answered_count: number; correct_count: number
}
const PER = 25

async function uploadImage(file: File) {
  const ext = ({ "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as Record<string, string>)[file.type]
  if (!ext) throw new Error("Formati nuk lejohet (JPG, PNG, WEBP).")
  if (file.size > 5 * 1024 * 1024) throw new Error("Fotoja është më e madhe se 5 MB.")
  const path = `q/${crypto.randomUUID()}.${ext}`
  const { error } = await supabase.storage.from("question-images").upload(path, file, { contentType: file.type })
  if (error) throw error
  return path
}

export function QuestionsPage() {
  const confirm = useConfirm()
  const [f, setF] = useState({ topic: "all", pool: "all", search: "" })
  const [applied, setApplied] = useState(f)
  const [page, setPage] = useState(0)
  const [dlg, setDlg] = useState<null | { q?: QRow }>(null)
  const { data, loading, error, reload } = useAsync(async () => {
    const [topics, res] = await Promise.all([
      q<Topic[]>(supabase.from("topics").select("*").order("sort_order")),
      rpc<{ total: number; rows: QRow[] }>("admin_list_questions", {
        p_topic: applied.topic === "all" ? null : applied.topic, p_pool: applied.pool === "all" ? null : applied.pool,
        p_search: applied.search || null, p_limit: PER, p_offset: page * PER,
      }),
    ])
    return { topics, ...res }
  }, [applied, page])

  if (error) return <ErrorBox error={error} onRetry={reload} />
  const pages = data ? Math.max(1, Math.ceil(data.total / PER)) : 1

  async function del(x: QRow) {
    if (!(await confirm({ message: "Të fshihet pyetja? Nëse është përdorur në provime, vetëm çaktivizohet.", okText: "Fshi", danger: true }))) return
    try { await rpc("admin_delete_question", { p_id: x.id }); reload() } catch (e) { toast.error(cleanErr(e)) }
  }

  return (
    <>
      <PageHeader title="Banka e pyetjeve" sub="Pyetjet e provimit zyrtar nuk shihen kurrë nga kandidatët. Statistikat tregojnë sa herë është shfaqur pyetja dhe sa e vështirë është."
        actions={<Button onClick={() => setDlg({})}><Plus /> Pyetje e re</Button>} />
      <form className="mb-4 flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); setPage(0); setApplied(f) }}>
        <Select value={f.topic} onValueChange={(v) => setF({ ...f, topic: v })}>
          <SelectTrigger className="w-56"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="all">Të gjitha temat</SelectItem>{data?.topics.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={f.pool} onValueChange={(v) => setF({ ...f, pool: v })}>
          <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="all">Provim + ushtrim</SelectItem><SelectItem value="exam">Vetëm provim</SelectItem><SelectItem value="practice">Vetëm ushtrim</SelectItem></SelectContent>
        </Select>
        <Input className="w-56" placeholder="Kërko tekst" value={f.search} onChange={(e) => setF({ ...f, search: e.target.value })} />
        <Button type="submit">Filtro</Button>
      </form>
      {loading && !data ? <PageLoading /> : data && (
        <Card>
          <CardContent>
            <Table>
              <TableHeader><TableRow><TableHead>Pyetja</TableHead><TableHead>Tema</TableHead><TableHead>Banka</TableHead><TableHead>Statistika</TableHead><TableHead /></TableRow></TableHeader>
              <TableBody>
                {data.rows.length === 0 && <TableRow><TableCell colSpan={5}>Asnjë pyetje.</TableCell></TableRow>}
                {data.rows.map((x) => {
                  const pc = x.answered_count ? Math.round((x.correct_count / x.answered_count) * 100) : null
                  return (
                    <TableRow key={x.id}>
                      <TableCell className="max-w-md whitespace-normal">
                        <b>{x.body}</b>{x.image_path && <> <Tag tone="gold">me foto</Tag></>}
                        <div className="mt-1 text-xs text-muted-foreground">{x.options.map((o, i) => `${"ABCD"[i]}${i === x.correct_index ? "✓" : ""}. ${o}`).join(" · ")}</div>
                      </TableCell>
                      <TableCell>{x.topic}</TableCell>
                      <TableCell><Tag tone={x.pool === "exam" ? "blue" : "gold"}>{x.pool === "exam" ? "Provim" : "Ushtrim"}</Tag>{!x.active && <> <Tag tone="bad">joaktive</Tag></>}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">Shfaqur: {x.exposure_count}<br />Saktë: {pc == null ? "—" : `${pc}%`}{pc != null && x.answered_count >= 20 && (pc < 20 || pc > 95) ? " ⚠️" : ""}</TableCell>
                      <TableCell>
                        <div className="flex gap-1.5">
                          <Button size="sm" variant="outline" onClick={() => setDlg({ q: x })}>Ndrysho</Button>
                          <Button size="sm" variant="destructive" onClick={() => void del(x)}>Fshi</Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
            <div className="mt-3 flex items-center justify-end gap-2 text-sm text-muted-foreground">
              Faqja {page + 1} / {pages} · {data.total} rezultate
              <Button size="sm" variant="outline" disabled={page <= 0} onClick={() => setPage(page - 1)} aria-label="Faqja e mëparshme"><ChevronLeft /></Button>
              <Button size="sm" variant="outline" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)} aria-label="Faqja tjetër"><ChevronRight /></Button>
            </div>
          </CardContent>
        </Card>
      )}

      {dlg && data && (
        <FormDialog open title={dlg.q ? "Ndrysho pyetjen" : "Pyetje e re"} onOpenChange={(o) => !o && setDlg(null)}
          intro="Çdo pyetje ka saktësisht 4 alternativa. Renditja përzihet automatikisht për çdo kandidat."
          fields={[
            { name: "topic_id", label: "Tema", type: "select", options: data.topics.map((t) => [t.id, t.name]), required: true },
            { name: "pool", label: "Banka", type: "select", options: [["exam", "Provim zyrtar"], ["practice", "Ushtrim"]] },
            { name: "body", label: "Pyetja", type: "textarea", rows: 3, required: true },
            { name: "image", label: "Foto (nëse duhet)", type: "image", upload: uploadImage, help: "JPG, PNG ose WEBP, deri 5 MB." },
            { name: "o0", label: "Alternativa A", required: true }, { name: "o1", label: "Alternativa B", required: true },
            { name: "o2", label: "Alternativa C", required: true }, { name: "o3", label: "Alternativa D", required: true },
            { name: "correct", label: "Përgjigjja e saktë", type: "select", options: [["0", "A"], ["1", "B"], ["2", "C"], ["3", "D"]] },
            { name: "explanation", label: "Shpjegimi (shfaqet vetëm në ushtrim)", type: "textarea", rows: 2 },
            { name: "active", label: "Aktive", type: "checkbox" },
          ]}
          initial={{
            topic_id: dlg.q?.topic_id ?? data.topics[0]?.id ?? "", pool: dlg.q?.pool ?? "exam", body: dlg.q?.body ?? "", image: dlg.q?.image_path ?? "",
            o0: dlg.q?.options[0] ?? "", o1: dlg.q?.options[1] ?? "", o2: dlg.q?.options[2] ?? "", o3: dlg.q?.options[3] ?? "",
            correct: String(dlg.q?.correct_index ?? 0), explanation: dlg.q?.explanation ?? "", active: dlg.q?.active ?? true,
          }}
          onSubmit={async (v: Values) => {
            const options = [v.o0, v.o1, v.o2, v.o3].map((s) => String(s).trim())
            if (new Set(options.map((s) => s.toLowerCase())).size < 4) throw new Error("Alternativat duhet të jenë të ndryshme.")
            await rpc("admin_save_question", { p_id: dlg.q?.id ?? null, p_topic: v.topic_id, p_body: v.body, p_options: options, p_correct: Number(v.correct), p_explanation: v.explanation, p_pool: v.pool, p_active: v.active, p_image: v.image || null })
            toast.success("Pyetja u ruajt."); reload()
          }} />
      )}
    </>
  )
}
