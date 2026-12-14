import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react"
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"

interface Opts { title?: string; message: string; okText?: string; danger?: boolean }
type Fn = (o: Opts | string) => Promise<boolean>
const Ctx = createContext<Fn | null>(null)

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [opts, setOpts] = useState<Opts | null>(null)
  const resolver = useRef<((v: boolean) => void) | null>(null)

  const confirm = useCallback<Fn>((o) => new Promise<boolean>((resolve) => {
    resolver.current = resolve
    setOpts(typeof o === "string" ? { message: o } : o)
  }), [])

  const close = (v: boolean) => { resolver.current?.(v); resolver.current = null; setOpts(null) }

  return (
    <Ctx.Provider value={confirm}>
      {children}
      <AlertDialog open={!!opts} onOpenChange={(o) => { if (!o) close(false) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{opts?.title ?? "Konfirmo"}</AlertDialogTitle>
            <AlertDialogDescription>{opts?.message}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => close(false)}>Anulo</AlertDialogCancel>
            <AlertDialogAction
              className={opts?.danger ? "bg-destructive text-white hover:bg-destructive/90" : undefined}
              onClick={() => close(true)}
            >
              {opts?.okText ?? "Vazhdo"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Ctx.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useConfirm(): Fn {
  const v = useContext(Ctx)
  if (!v) throw new Error("useConfirm jashtë ConfirmProvider")
  return v
}
