import type { ActiveAttempt } from "@/lib/types"

/** Mban përkohësisht provimin që sapo u nis (para se faqja /take ta lexojë). */
export const examStore: { current: ActiveAttempt | null } = { current: null }
