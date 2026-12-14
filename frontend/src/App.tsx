import type { ReactNode } from "react"
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom"
import { Toaster } from "@/components/ui/sonner"
import { PageLoading } from "@/components/app/bits"
import { AppShell } from "@/components/app/AppShell"
import { ConfirmProvider } from "@/components/app/confirm"
import { AuthProvider, useAuth } from "@/auth/AuthProvider"
import { REQUIRE_ADMIN_MFA } from "@/config"
import { AuthPage, SetPasswordPage } from "@/pages/AuthPages"
import { MfaGate } from "@/pages/MfaGate"
import { VerifyPage } from "@/pages/Verify"
import { HomePage } from "@/pages/teacher/Home"
import { LessonPage, LessonsPage } from "@/pages/teacher/Lessons"
import { ExamPage, PracticePage, ResultPage } from "@/pages/teacher/ExamPages"
import { RunnerPage } from "@/pages/teacher/Runner"
import { CertsPage, ProfilePage } from "@/pages/teacher/CertsProfile"
import { DashboardPage } from "@/pages/admin/Dashboard"
import { UsersPage } from "@/pages/admin/Users"
import { AdminsPage } from "@/pages/admin/Admins"
import { LessonsAdminPage } from "@/pages/admin/Content"
import { QuestionsPage } from "@/pages/admin/Questions"
import { AttemptsPage, AuditPage, CertsAdminPage, ConfigPage, SessionsPage } from "@/pages/admin/Operations"

/** Porta: hyrje → fjalëkalim → MFA (administratorët) → aplikacioni. */
function Gate() {
  const { loading, session, profile, aal, recovery, isAdmin } = useAuth()
  if (loading) return <PageLoading />
  if (!session || !profile) return <AuthPage />
  if (recovery) return <SetPasswordPage forced={false} />
  if (profile.must_change_password) return <SetPasswordPage forced />
  if (REQUIRE_ADMIN_MFA && isAdmin && aal.current !== "aal2") return <MfaGate />
  return <AppShell />
}

function AdminOnly({ children, superOnly }: { children: ReactNode; superOnly?: boolean }) {
  const { isAdmin, isSuper } = useAuth()
  if (!isAdmin || (superOnly && !isSuper)) return <Navigate to={isAdmin ? "/a" : "/"} replace />
  return <>{children}</>
}

function Home() {
  const { isAdmin } = useAuth()
  return isAdmin ? <Navigate to="/a" replace /> : <HomePage />
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ConfirmProvider>
          <Routes>
            <Route path="/verify" element={<VerifyPage />} />
            <Route element={<Gate />}>
              <Route path="/" element={<Home />} />
              <Route path="/lessons" element={<LessonsPage />} />
              <Route path="/lesson/:id" element={<LessonPage />} />
              <Route path="/practice" element={<PracticePage />} />
              <Route path="/exam" element={<ExamPage />} />
              <Route path="/take" element={<RunnerPage />} />
              <Route path="/result/:id" element={<ResultPage />} />
              <Route path="/certs" element={<CertsPage />} />
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/a" element={<AdminOnly><DashboardPage /></AdminOnly>} />
              <Route path="/a/users" element={<AdminOnly><UsersPage /></AdminOnly>} />
              <Route path="/a/admins" element={<AdminOnly superOnly><AdminsPage /></AdminOnly>} />
              <Route path="/a/lessons" element={<AdminOnly><LessonsAdminPage /></AdminOnly>} />
              <Route path="/a/questions" element={<AdminOnly><QuestionsPage /></AdminOnly>} />
              <Route path="/a/sessions" element={<AdminOnly><SessionsPage /></AdminOnly>} />
              <Route path="/a/attempts" element={<AdminOnly><AttemptsPage /></AdminOnly>} />
              <Route path="/a/certs" element={<AdminOnly><CertsAdminPage /></AdminOnly>} />
              <Route path="/a/config" element={<AdminOnly><ConfigPage /></AdminOnly>} />
              <Route path="/a/audit" element={<AdminOnly><AuditPage /></AdminOnly>} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
          <Toaster position="bottom-right" />
        </ConfirmProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}
