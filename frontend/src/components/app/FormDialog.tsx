import { useEffect, useState, type FormEvent } from "react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { Notice } from "@/components/app/bits"
import { QuestionImage } from "@/components/app/QuestionImage"
import { cleanErr } from "@/lib/api"

export interface FieldDef {
  name: string
  label: string
  type?: "text" | "email" | "number" | "textarea" | "select" | "checkbox" | "checks" | "image" | "datetime-local"
  options?: [string, string][]
  required?: boolean
  help?: string
  rows?: number
  min?: number
  max?: number
  /** për type "image": ngarkon skedarin dhe kthen shtegun */
  upload?: (file: File) => Promise<string>
}
export type Values = Record<string, string | number | boolean | null>

interface Props {
  open: boolean
  onOpenChange: (o: boolean) => void
  title: string
  intro?: string
  fields: FieldDef[]
  initial?: Values
  submitText?: string
  onSubmit: (v: Values) => Promise<void>
}

/** Formular i përgjithshëm brenda dialogu (shadcn). Gabimet e serverit shfaqen brenda dialogut. */
export function FormDialog({ open, onOpenChange, title, intro, fields, initial = {}, submitText = "Ruaj", onSubmit }: Props) {
  const [vals, setVals] = useState<Values>({})
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => { if (open) { setVals({ ...initial }); setErr(null) } }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  const set = (n: string, v: string | number | boolean | null) => setVals((s) => ({ ...s, [n]: v }))

  async function submit(e: FormEvent) {
    e.preventDefault(); setErr(null); setBusy(true)
    try {
      const out: Values = {}
      for (const f of fields) {
        const v = vals[f.name]
        out[f.name] = f.type === "number" ? (v === "" || v == null ? null : Number(v)) : f.type === "checkbox" ? v === true : (v ?? "")
      }
      await onSubmit(out); onOpenChange(false)
    } catch (x) { setErr(cleanErr(x)) } finally { setBusy(false) }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="font-heading text-xl">{title}</DialogTitle>
          {intro && <DialogDescription>{intro}</DialogDescription>}
        </DialogHeader>
        {err && <Notice tone="err">{err}</Notice>}
        <form onSubmit={submit} className="space-y-3" autoComplete="off">
          {fields.map((f) => {
            const v = vals[f.name]
            if (f.type === "checkbox") return (
              <label key={f.name} className="flex items-center gap-2 text-sm">
                <Checkbox checked={v === true} onCheckedChange={(c) => set(f.name, c === true)} /> {f.label}
              </label>
            )
            if (f.type === "image") return (
              <div key={f.name} className="space-y-1.5">
                <Label htmlFor={`fd-${f.name}`}>{f.label}</Label>
                {v ? (
                  <>
                    <QuestionImage path={String(v)} />
                    <Button type="button" variant="outline" size="sm" onClick={() => set(f.name, "")}>Hiq foton</Button>
                  </>
                ) : (
                  <Input id={`fd-${f.name}`} type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={async (e) => {
                    const file = e.target.files?.[0]
                    if (!file) return
                    setErr(null); setBusy(true)
                    try { set(f.name, await f.upload!(file)) } catch (x) { setErr(cleanErr(x)) } finally { setBusy(false) }
                  }} />
                )}
                {f.help && <p className="text-xs text-muted-foreground">{f.help}</p>}
              </div>
            )
            if (f.type === "checks") {
              const sel = String(v ?? "").split(",").filter(Boolean)
              return (
                <fieldset key={f.name} className="space-y-1.5">
                  <legend className="mb-1.5 text-sm font-medium">{f.label}</legend>
                  <div className="max-h-48 space-y-2 overflow-y-auto rounded-lg border p-3">
                    {f.options!.map(([val, lab]) => (
                      <label key={val} className="flex items-center gap-2 text-sm">
                        <Checkbox checked={sel.includes(val)} onCheckedChange={(c) => set(f.name, (c === true ? [...sel, val] : sel.filter((x) => x !== val)).join(","))} /> {lab}
                      </label>
                    ))}
                  </div>
                  {f.help && <p className="text-xs text-muted-foreground">{f.help}</p>}
                </fieldset>
              )
            }
            return (
              <div key={f.name} className="space-y-1.5">
                <Label htmlFor={`fd-${f.name}`}>{f.label}{f.required ? " *" : ""}</Label>
                {f.type === "textarea" ? (
                  <Textarea id={`fd-${f.name}`} rows={f.rows ?? 5} required={f.required} value={String(v ?? "")} onChange={(e) => set(f.name, e.target.value)} />
                ) : f.type === "select" ? (
                  <Select value={String(v ?? "")} onValueChange={(x) => set(f.name, x)}>
                    <SelectTrigger id={`fd-${f.name}`} className="w-full"><SelectValue placeholder="— zgjidhni —" /></SelectTrigger>
                    <SelectContent>{f.options!.map(([val, lab]) => <SelectItem key={val} value={val}>{lab}</SelectItem>)}</SelectContent>
                  </Select>
                ) : (
                  <Input id={`fd-${f.name}`} type={f.type ?? "text"} required={f.required} min={f.min} max={f.max} value={String(v ?? "")} onChange={(e) => set(f.name, e.target.value)} />
                )}
                {f.help && <p className="text-xs text-muted-foreground">{f.help}</p>}
              </div>
            )
          })}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Anulo</Button>
            <Button type="submit" disabled={busy}>{submitText}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
