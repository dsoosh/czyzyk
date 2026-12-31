import { Navigate, Route, Routes } from "react-router";
import { useAuth } from "./auth/AuthProvider";
import { Layout } from "./components/Layout";
import { useLanding } from "./lib/useLanding";
import { AdminLayout } from "./pages/admin/AdminLayout";
import { AllowedEmailsPage } from "./pages/admin/AllowedEmailsPage";
import { DevicesPage } from "./pages/admin/DevicesPage";
import { GroupsPage } from "./pages/admin/GroupsPage";
import { ImportPage } from "./pages/admin/ImportPage";
import { KindergartenPage } from "./pages/admin/KindergartenPage";
import { LlmCallsPage } from "./pages/admin/LlmCallsPage";
import { PromptsPage } from "./pages/admin/PromptsPage";
import { CleanupsPage } from "./pages/admin/CleanupsPage";
import { ContactsPage } from "./pages/admin/ContactsPage";
import { ReviewPage } from "./pages/admin/ReviewPage";
import { EvalCasePage } from "./pages/admin/EvalCasePage";
import { EvalRunPage } from "./pages/admin/EvalRunPage";
import { TestsPage } from "./pages/admin/TestsPage";
import { CalendarPage } from "./pages/CalendarPage";
import { ChatsPage } from "./pages/chats/ChatsPage";
import { GroupHistoryPage } from "./pages/chats/GroupHistoryPage";
import { EventPage } from "./pages/EventPage";
import { ActionsPage } from "./pages/lists/ActionsPage";
import { BringListPage } from "./pages/lists/BringListPage";
import { ClosuresPage } from "./pages/lists/ClosuresPage";
import { ListsLayout } from "./pages/lists/ListsLayout";
import { PaymentsPage } from "./pages/lists/PaymentsPage";
import { LoginPage } from "./pages/LoginPage";
import { ConsentPage, takePendingConsent } from "./pages/ConsentPage";
import { NoAccessPage } from "./pages/NoAccessPage";
import { SettingsPage } from "./pages/settings/SettingsPage";
import { SourcePage } from "./pages/SourcePage";
import { TodayPage } from "./pages/TodayPage";
import { WaitingPage } from "./pages/WaitingPage";

export function App() {
  const { state, refreshProfile } = useAuth();

  // Signing in returns to the home page, so the request to connect Claude is remembered (mcp-access).
  const consent = takePendingConsent();

  const landing = useLanding(state.status === "loading");
  // Sign-in shows the same landing itself, so nobody waits for its button.
  if (landing && state.status !== "signed_out") return <LoginPage starting />;

  switch (state.status) {
    case "loading":
      return <LoginPage starting />;
    case "signed_out":
      return <LoginPage />;
    case "no_access":
      return <NoAccessPage message={state.message} />;
    case "waiting":
      return <WaitingPage email={state.email} rejected={state.rejected} />;
    case "error":
      return (
        <div className="p-8 text-center">
          <p role="alert">{state.message}</p>
          <button type="button" className="mt-4 underline" onClick={() => void refreshProfile()}>
            Spróbuj ponownie
          </button>
        </div>
      );
    case "ready":
      if (consent) return <ConsentPage authorizationId={consent} />;
      return (
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<TodayPage />} />
            <Route path="kalendarz" element={<CalendarPage />} />
            <Route path="kalendarz/wydarzenie/:id" element={<EventPage />} />
            <Route path="zrodlo/:kind/:id" element={<SourcePage />} />
            <Route path="czaty" element={<ChatsPage />} />
            <Route path="czaty/:id" element={<GroupHistoryPage />} />
            <Route path="ustawienia" element={<SettingsPage />} />
            <Route path="listy" element={<ListsLayout />}>
              <Route index element={<BringListPage />} />
              <Route path="platnosci" element={<PaymentsPage />} />
              <Route path="sprawy" element={<ActionsPage />} />
              <Route path="dni-wolne" element={<ClosuresPage />} />
            </Route>
            {state.profile.role === "admin" && (
              <Route path="admin" element={<AdminLayout />}>
                <Route index element={<AllowedEmailsPage />} />
                <Route path="urzadzenia" element={<DevicesPage />} />
                <Route path="grupy" element={<GroupsPage />} />
                <Route path="przeglad" element={<ReviewPage />} />
                <Route path="porzadki" element={<CleanupsPage />} />
                <Route path="import" element={<ImportPage />} />
                <Route path="przedszkole" element={<KindergartenPage />} />
                <Route path="kontakty" element={<ContactsPage />} />
                <Route path="prompty" element={<PromptsPage />} />
                <Route path="llm" element={<LlmCallsPage />} />
                <Route path="testy" element={<TestsPage />} />
                <Route path="testy/uruchomienia/:id" element={<EvalRunPage />} />
                <Route path="testy/:id" element={<EvalCasePage />} />
              </Route>
            )}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      );
  }
}
