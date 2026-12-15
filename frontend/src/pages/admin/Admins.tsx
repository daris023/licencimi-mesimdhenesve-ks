import { Plus } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ErrorBox, PageHeader, PageLoading, Tag, useAsync } from "@/components/app/bits"
import { FormDialog, type Values } from "@/components/app/FormDialog"
import { fmtDate, rpc } from "@/lib/api"
import type { Role } from "@/lib/types"
import { callAdminFn, genPw } from "@/pages/admin/Users"

interface Row { id: string; email: string; full_name: string; role: Role; is_active: boolean; must_change_password: boolean; created_at: string }

export function AdminsPage() {
  const [open, setOpen] = useState(false)
  const { data, loading, error, reload } = useAsync(async () => {
    const [a, s] = await Promise.all([
      rpc<Row[]>("admin_list_users", { p_role: "admin", p_limit: 100, p_offset: 0 }),
      rpc<Row[]>("admin_list_users", { p_role: "super_admin", p_limit: 100, p_offset: 0 }),
    ])
    return [...s, ...a]
  }, [])
  if (loading) return <PageLoading />
  if (error || !data) return <ErrorBox error={error ?? "Gabim"} onRetry={reload} />
  return (
    <>
      <PageHeader title="Administratorët e Ministrisë" sub="Vetëm super-administratori krijon llogari administratorësh. Fjalëkalimi i përkohshëm detyron ndryshim në hyrjen e parë."
        actions={<Button onClick={() => setOpen(true)}><Plus /> Krijo administrator</Button>} />
      <Card>
        <CardContent>
          <Table>
            <TableHeader><TableRow><TableHead>Emri</TableHead><TableHead>Email</TableHead><TableHead>Roli</TableHead><TableHead>Statusi</TableHead><TableHead>Krijuar</TableHead></TableRow></TableHeader>
            <TableBody>
              {data.map((u) => (
                <TableRow key={u.id}>
                  <TableCell><b>{u.full_name}</b></TableCell><TableCell>{u.email}</TableCell>
                  <TableCell><Tag tone="blue">{u.role === "super_admin" ? "Super-administrator" : "Administrator"}</Tag></TableCell>
                  <TableCell><Tag tone={u.is_active ? "ok" : "bad"}>{u.is_active ? "Aktiv" : "Çaktivizuar"}</Tag>{u.must_change_password && <> <Tag tone="warn">pret ndryshim fjalëkalimi</Tag></>}</TableCell>
                  <TableCell>{fmtDate(u.created_at)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      <FormDialog open={open} onOpenChange={setOpen} title="Krijo administrator" submitText="Krijo"
        intro="Personi do të hyjë me emailin dhe fjalëkalimin e përkohshëm. Do t'i kërkohet ta ndryshojë menjëherë dhe të aktivizojë autentikimin me dy hapa."
        fields={[
          { name: "full_name", label: "Emri dhe mbiemri", required: true },
          { name: "email", label: "Email institucional", type: "email", required: true },
          { name: "password", label: "Fjalëkalimi i përkohshëm (min. 12, shkronjë e madhe, e vogël, numër)", required: true },
          { name: "role", label: "Roli", type: "select", options: [["admin", "Administrator"], ["super_admin", "Super-administrator"]] },
        ]}
        initial={{ password: genPw(), role: "admin" }}
        onSubmit={async (v: Values) => {
          await callAdminFn({ action: "create", email: v.email, full_name: v.full_name, password: v.password, role: v.role })
          toast.success("Administratori u krijua. Jepini fjalëkalimin e përkohshëm."); reload()
        }} />
    </>
  )
}
