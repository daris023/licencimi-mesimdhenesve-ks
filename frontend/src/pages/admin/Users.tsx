import { ChevronLeft, ChevronRight } from "lucide-react"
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
import { useAuth } from "@/auth/AuthProvider"
import { cleanErr, fmtDate, rpc } from "@/lib/api"
import { supabase } from "@/lib/supabase"
import type { Role, Verification } from "@/lib/types"

interface UserRow {
  id: string; email: string; full_name: string; phone: string | null; municipality: string | null; subject_profile: string | null
  personal_number: string | null; role: Role; is_active: boolean; must_change_password: boolean; created_at: string
  verification_status: Verification; verification_note: string | null; diploma_path: string | null
}
const ROLE: Record<Role, string> = { teacher: "Kandidat", admin: "Administrator", super_admin: "Super-administrator" }
const VER: Record<Verification, ["warn" | "ok" | "bad", string]> = { pending: ["warn", "Në pritje"], verified: ["ok", "I verifikuar"], rejected: ["bad", "I refuzuar"] }
const PER = 25

export function genPw() {
  const a = "abcdefghjkmnpqrstuvwxyz", b = "ABCDEFGHJKLMNPQRSTUVWXYZ", n = "23456789", all = a + b + n
  const r = (s: string) => s[crypto.getRandomValues(new Uint32Array(1))[0] % s.length]
  const chars = [r(a), r(b), r(n)]
  while (chars.length < 14) chars.push(r(all))
  for (let i = chars.length - 1; i > 0; i--) { const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1); [chars[i], chars[j]] = [chars[j], chars[i]] }
  return chars.join("")
}

export async function callAdminFn(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke("admin-users", { body })
  if (error) {
    let msg = error.message
    try { const j = await (error as unknown as { context: Response }).context.json(); if (j?.error) msg = j.error } catch { /* ignore */ }
    throw new Error(msg)
  }
  if (data?.error) throw new Error(data.error)
  return data
}

type Dlg = null | { kind: "verify" | "role" | "pw"; u: UserRow }

export function UsersPage() {
  const { profile: me, isSuper } = useAuth()
  const confirm = useConfirm()
  const [search, setSearch] = useState("")
  const [role, setRole] = useState("all")
  const [page, setPage] = useState(0)
  const [applied, setApplied] = useState({ search: "", role: "all" })
  const [dlg, setDlg] = useState<Dlg>(null)
  const { data: rows, loading, error, reload } = useAsync(
    () => rpc<UserRow[]>("admin_list_users", { p_search: applied.search || null, p_role: applied.role === "all" ? null : applied.role, p_limit: PER, p_offset: page * PER }),
    [applied.search, applied.role, page],
  )

  async function toggleActive(u: UserRow) {
    const on = !u.is_active
    if (!(await confirm({ message: on ? "Të aktivizohet llogaria?" : "Të çaktivizohet llogaria? Përdoruesi nuk do të mund të hyjë.", danger: !on }))) return
    try { await rpc("admin_set_user_active", { p_user: u.id, p_active: on }); reload() } catch (e) { toast.error(cleanErr(e)) }
  }
  async function openDiploma(path: string) {
    const { data, error: e } = await supabase.storage.from("diplomas").createSignedUrl(path, 120)
    if (e) return toast.error(cleanErr(e))
    window.open(data.signedUrl, "_blank", "noopener")
  }

  return (
    <>
      <PageHeader title="Përdoruesit" sub="Kandidatët dhe administratorët." />
      <form className="mb-4 flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); setPage(0); setApplied({ search: search.trim(), role }) }}>
        <Input className="w-64" placeholder="Kërko emër ose email" value={search} onChange={(e) => setSearch(e.target.value)} />
        <Select value={role} onValueChange={setRole}>
          <SelectTrigger className="w-52"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Të gjithë rolet</SelectItem>
            {(Object.keys(ROLE) as Role[]).map((r) => <SelectItem key={r} value={r}>{ROLE[r]}</SelectItem>)}
          </SelectContent>
        </Select>
        <Button type="submit">Kërko</Button>
      </form>
      {loading ? <PageLoading /> : error || !rows ? <ErrorBox error={error ?? "Gabim"} onRetry={reload} /> : (
        <Card>
          <CardContent>
            <Table>
              <TableHeader><TableRow>
                <TableHead>Emri</TableHead><TableHead>Komuna / profili</TableHead><TableHead>Roli</TableHead><TableHead>Dosja</TableHead><TableHead>Statusi</TableHead><TableHead>Veprime</TableHead>
              </TableRow></TableHeader>
              <TableBody>
                {rows.length === 0 && <TableRow><TableCell colSpan={6}>Asnjë rezultat.</TableCell></TableRow>}
                {rows.map((u) => (
                  <TableRow key={u.id}>
                    <TableCell><b>{u.full_name || "—"}</b><div className="text-xs text-muted-foreground">{u.email}<br />{u.personal_number}</div></TableCell>
                    <TableCell>{u.municipality || "—"}<div className="text-xs text-muted-foreground">{u.subject_profile}</div></TableCell>
                    <TableCell><Tag tone="blue">{ROLE[u.role]}</Tag></TableCell>
                    <TableCell>
                      {u.role === "teacher" ? (
                        <>
                          <Tag tone={VER[u.verification_status][0]}>{VER[u.verification_status][1]}</Tag>
                          {u.diploma_path ? <div><button className="text-xs text-primary underline" onClick={() => void openDiploma(u.diploma_path!)}>Shiko diplomën</button></div> : <div className="text-xs text-muted-foreground">pa dokument</div>}
                        </>
                      ) : "—"}
                    </TableCell>
                    <TableCell><Tag tone={u.is_active ? "ok" : "bad"}>{u.is_active ? "Aktiv" : "Çaktivizuar"}</Tag><div className="text-xs text-muted-foreground">{fmtDate(u.created_at)}</div></TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1.5">
                        {u.role === "teacher" && <Button size="sm" onClick={() => setDlg({ kind: "verify", u })}>Verifiko</Button>}
                        {u.id !== me?.id && <Button size="sm" variant="outline" onClick={() => void toggleActive(u)}>{u.is_active ? "Çaktivizo" : "Aktivizo"}</Button>}
                        {isSuper && u.id !== me?.id && <Button size="sm" variant="outline" onClick={() => setDlg({ kind: "role", u })}>Roli</Button>}
                        {isSuper && u.id !== me?.id && <Button size="sm" variant="outline" onClick={() => setDlg({ kind: "pw", u })}>Fjalëkalimi</Button>}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <div className="mt-3 flex items-center justify-end gap-2 text-sm text-muted-foreground">
              <Button size="sm" variant="outline" disabled={page <= 0} onClick={() => setPage(page - 1)} aria-label="Faqja e mëparshme"><ChevronLeft /></Button>
              Faqja {page + 1}
              <Button size="sm" variant="outline" disabled={rows.length < PER} onClick={() => setPage(page + 1)} aria-label="Faqja tjetër"><ChevronRight /></Button>
            </div>
          </CardContent>
        </Card>
      )}

      {dlg?.kind === "verify" && (
        <FormDialog open title={`Verifiko dosjen: ${dlg.u.full_name}`} onOpenChange={(o) => !o && setDlg(null)}
          fields={[{ name: "status", label: "Vendimi", type: "select", options: [["verified", "Verifikuar"], ["rejected", "Refuzuar"], ["pending", "Në pritje"]] }, { name: "note", label: "Shënim (i dukshëm për kandidatin)", type: "textarea", rows: 3 }]}
          initial={{ status: "verified", note: "" }}
          onSubmit={async (v: Values) => { await rpc("admin_verify_user", { p_user: dlg.u.id, p_status: v.status, p_note: v.note || null }); toast.success("U ruajt."); reload() }} />
      )}
      {dlg?.kind === "role" && (
        <FormDialog open title={`Roli: ${dlg.u.full_name}`} onOpenChange={(o) => !o && setDlg(null)}
          fields={[{ name: "role", label: "Roli", type: "select", options: (Object.keys(ROLE) as Role[]).map((r) => [r, ROLE[r]]) }]}
          initial={{ role: dlg.u.role }}
          onSubmit={async (v: Values) => { await rpc("admin_set_role", { p_user: dlg.u.id, p_role: v.role }); toast.success("Roli u ndryshua."); reload() }} />
      )}
      {dlg?.kind === "pw" && (
        <FormDialog open title={`Rivendos fjalëkalimin: ${dlg.u.full_name}`} onOpenChange={(o) => !o && setDlg(null)} submitText="Rivendos"
          intro="Jepni këtë fjalëkalim të përkohshëm personit. Do t'i kërkohet ta ndryshojë në hyrjen e parë."
          fields={[{ name: "password", label: "Fjalëkalimi i përkohshëm (min. 12, shkronjë e madhe, e vogël, numër)", required: true }]}
          initial={{ password: genPw() }}
          onSubmit={async (v: Values) => { await callAdminFn({ action: "reset_password", user_id: dlg.u.id, password: v.password }); toast.success("Fjalëkalimi u rivendos.") }} />
      )}
    </>
  )
}
