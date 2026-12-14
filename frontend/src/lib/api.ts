/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabase } from "@/lib/supabase"

const MAP: [string, string][] = [
  ["Invalid login credentials", "Email ose fjalëkalim i gabuar."],
  ["Email not confirmed", "Emaili nuk është konfirmuar. Kontrolloni kutinë postare."],
  ["User already registered", "Ky email është tashmë i regjistruar."],
  ["Failed to fetch", "Nuk ka lidhje me serverin. Provoni përsëri."],
  ["Password should be at least", "Fjalëkalimi është shumë i shkurtër."],
  ["Invalid TOTP code", "Kodi i pavlefshëm. Provoni përsëri."],
]

export function cleanErr(e: unknown): string {
  const m = (e as any)?.message || (e as any)?.error_description || String(e ?? "Gabim i panjohur")
  for (const [k, v] of MAP) if (m.includes(k)) return v
  return String(m).replace(/^.*?exception:\s*/i, "")
}

export async function rpc<T = any>(name: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(name, args ?? {})
  if (error) throw new Error(cleanErr(error))
  return data as T
}

/** Ekzekuton një query Supabase dhe ngre gabim të pastruar nëse dështon. */
export async function q<T = any>(p: PromiseLike<{ data: any; error: any }>): Promise<T> {
  const { data, error } = await p
  if (error) throw new Error(cleanErr(error))
  return data as T
}

export const fmt = (d?: string | null) =>
  d ? new Date(d).toLocaleString("sq-AL", { dateStyle: "medium", timeStyle: "short" }) : "—"
export const fmtDate = (d?: string | null) =>
  d ? new Date(d).toLocaleDateString("sq-AL", { dateStyle: "medium" }) : "—"

export const toLocalInput = (iso?: string | null) => {
  if (!iso) return ""
  const d = new Date(iso)
  const p = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}
export const fromLocalInput = (v: string) => (v ? new Date(v).toISOString() : null)

/** URL të nënshkruara (1 orë) për skedarët privatë të mësimeve. */
export async function signedUrls(paths: (string | null | undefined)[]): Promise<Record<string, string>> {
  const list = paths.filter((p): p is string => !!p)
  if (!list.length) return {}
  const { data, error } = await supabase.storage.from("lesson-files").createSignedUrls(list, 3600)
  if (error) throw error
  return Object.fromEntries((data ?? []).filter((d) => d.signedUrl && d.path).map((d) => [d.path as string, d.signedUrl as string]))
}

export const strongPw = (p: string, min = 10) =>
  p.length >= min && /[a-z]/.test(p) && /[A-Z]/.test(p) && /\d/.test(p)
