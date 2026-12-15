import { useEffect, useState } from "react"
import { supabase } from "@/lib/supabase"
import { cn } from "@/lib/utils"

/** Foto private e pyetjes: lidhje e nënshkruar, e vlefshme 10 minuta. */
export function QuestionImage({ path, className }: { path: string; className?: string }) {
  const [state, setState] = useState<{ path: string; url: string | null }>({ path: "", url: null })
  useEffect(() => {
    let alive = true
    void supabase.storage.from("question-images").createSignedUrl(path, 600).then(({ data }) => {
      if (alive) setState({ path, url: data?.signedUrl ?? "" })
    })
    return () => { alive = false }
  }, [path])
  if (state.path !== path) return <div className={cn("h-48 animate-pulse rounded-xl bg-muted", className)} />
  if (!state.url) return <p className="text-sm text-destructive">Fotoja e pyetjes nuk u ngarkua. Njoftoni mbikëqyrësin.</p>
  return <img src={state.url} alt="Foto e pyetjes" draggable={false} className={cn("max-h-72 w-full rounded-xl border bg-white object-contain", className)} />
}
