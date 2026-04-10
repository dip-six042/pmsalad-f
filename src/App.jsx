import React, { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from './lib/queryClient';
import { AppProvider, useApp } from './context/AppContext';
import { ClockPreferencesProvider } from './context/ClockPreferencesContext';

import Sidebar from './components/Sidebar';
import Topbar from './components/Topbar';
import TaskDrawer from './components/TaskDrawer';
import CommandPalette from './components/CommandPalette';
import NotificationsModal from './components/NotificationsModal';
import RequireAuth from './components/RequireAuth';
import BootstrapSplashGate from './components/BootstrapSplashGate';
import RoleRouteGuard from './components/RoleRouteGuard';
import WorkspaceRoleSync from './components/WorkspaceRoleSync';
import IdleSessionWatcher from './components/IdleSessionWatcher';
import PageRouteFallback from './components/PageRouteFallback';

import Login from './pages/Login';
import Signup from './pages/Signup';
import Onboarding from './pages/onboarding/Onboarding';
import AcceptInvite from './pages/AcceptInvite';

const Home = lazy(() => import('./pages/Home'));
const ExecutionMap = lazy(() => import('./pages/ExecutionMap'));
const Projects = lazy(() => import('./pages/Projects'));
const ProjectDetail = lazy(() => import('./pages/ProjectDetail'));
const MyTasks = lazy(() => import('./pages/MyTasks'));
const KanbanBoard = lazy(() => import('./pages/KanbanBoard'));
const MeetingExtract = lazy(() => import('./pages/MeetingExtract'));
const Approvals = lazy(() => import('./pages/Approvals'));
const EscalationRouter = lazy(() => import('./pages/EscalationRouter'));
const OrgChart = lazy(() => import('./pages/OrgChart'));
const OrgAIChat = lazy(() => import('./pages/OrgAIChat'));
const InsightsNarratives = lazy(() => import('./pages/InsightsNarratives'));
const OKRWeights = lazy(() => import('./pages/OKRWeights'));
const OKRPlanning = lazy(() => import('./pages/OKRPlanning'));
const QuarterlyPlan = lazy(() => import('./pages/QuarterlyPlan'));
const WikiDraft = lazy(() => import('./pages/WikiDraft'));
const AuditLog = lazy(() => import('./pages/AuditLog'));
const Settings = lazy(() => import('./pages/Settings'));
const MeetingSearch = lazy(() => import('./pages/MeetingSearch'));
const StandupGen = lazy(() => import('./pages/StandupGen'));

function KeyboardShortcuts() {
  const { togglePalette } = useApp();
  useEffect(() => {
    function onKey(e) {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        togglePalette();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [togglePalette]);
  return null;
}

function AppShell() {
  return (
    <div className="dos-app-shell flex h-screen w-full min-w-0 max-w-none overflow-hidden">
      <Sidebar />
      <div className="flex min-h-0 min-w-0 flex-1 basis-0 flex-col overflow-hidden">
        <Topbar />
        <main className="min-h-0 min-w-0 w-full max-w-none flex-1 overflow-x-hidden overflow-y-auto">
          <Suspense fallback={<PageRouteFallback />}>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/execution/projects" element={<Projects />} />
              <Route path="/execution/projects/:id" element={<ProjectDetail />} />
              <Route path="/execution/map" element={<ExecutionMap />} />
              <Route path="/execution/kanban" element={<KanbanBoard />} />
              <Route path="/execution/tasks" element={<MyTasks />} />
              <Route path="/workflow/meetings" element={<MeetingExtract />} />
              <Route path="/workflow/approvals" element={<Approvals />} />
              <Route path="/workflow/escalations" element={<EscalationRouter />} />
              <Route path="/people/org-chart" element={<OrgChart />} />
              <Route path="/people/okr-impact" element={<OKRWeights />} />
              <Route path="/intelligence/assistant" element={<OrgAIChat />} />
              <Route path="/intelligence/insights" element={<InsightsNarratives />} />
              <Route path="/intelligence/okr" element={<OKRWeights />} />
              <Route path="/intelligence/okr-planning" element={<OKRPlanning />} />
              <Route path="/intelligence/quarterly" element={<QuarterlyPlan />} />
              <Route path="/intelligence/wiki" element={<WikiDraft />} />
              <Route path="/meeting-extract" element={<MeetingExtract />} />
              <Route path="/org-ai-chat" element={<OrgAIChat />} />
              <Route path="/standup-gen" element={<StandupGen />} />
              <Route path="/meeting-search" element={<MeetingSearch />} />
              <Route path="/okr-weights" element={<OKRWeights />} />
              <Route path="/escalation" element={<EscalationRouter />} />
              <Route path="/wiki-draft" element={<WikiDraft />} />
              <Route path="/insights" element={<InsightsNarratives />} />
              <Route path="/governance/audit" element={<AuditLog />} />
              <Route path="/system/settings" element={<Settings />} />
            </Routes>
          </Suspense>
        </main>
      </div>
    </div>
  );
}

function AuthenticatedTree() {
  return (
    <>
      <IdleSessionWatcher />
      <WorkspaceRoleSync />
      <RoleRouteGuard>
        <AppShell />
      </RoleRouteGuard>
      <TaskDrawer />
      <NotificationsModal />
      <CommandPalette />
      <KeyboardShortcuts />
    </>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <ClockPreferencesProvider>
        <AppProvider>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<Signup />} />
            <Route path="/accept-invite" element={<AcceptInvite />} />
            <Route
              path="/onboarding/*"
              element={(
                <RequireAuth>
                  <Onboarding />
                </RequireAuth>
              )}
            />
            <Route
              path="/*"
              element={(
                <RequireAuth>
                  <BootstrapSplashGate>
                    <AuthenticatedTree />
                  </BootstrapSplashGate>
                </RequireAuth>
              )}
            />
          </Routes>
        </AppProvider>
        </ClockPreferencesProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
