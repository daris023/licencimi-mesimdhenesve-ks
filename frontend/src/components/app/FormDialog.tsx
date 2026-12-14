import { useEffect, useState, type FormEvent } from "react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { Notice } from "@/components/app/bits"
import { cleanErr } from "@/lib/api"

export interface FieldDef {
  name: string
  label: string
  type?: "text" | "email" | "number" | "textarea" | "select" | "checkbox" | "datetime-local"
  options?: [string, string][]
  required?: boolean
  help?: string
  rows?: number
  min?: number
  max?: number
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
            return (
              <div key={f.name} className="space-y-1.5">
                <Label>{f.label}{f.required ? " *" : ""}</Label>
                {f.type === "textarea" ? (
                  <Textarea rows={f.rows ?? 5} required={f.required} value={String(v ?? "")} onChange={(e) => set(f.name, e.target.value)} />
                ) : f.type === "select" ? (
                  <Select value={String(v ?? "")} onValueChange={(x) => set(f.name, x)}>
                    <SelectTrigger className="w-full"><SelectValue placeholder="— zgjidhni —" /></SelectTrigger>
                    <SelectContent>{f.options!.map(([val, lab]) => <SelectItem key={val} value={val}>{lab}</SelectItem>)}</SelectContent>
                  </Select>
                ) : (
                  <Input type={f.type ?? "text"} required={f.required} min={f.min} max={f.max} value={String(v ?? "")} onChange={(e) => set(f.name, e.target.value)} />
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
