import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  CheckSquare,
  FileSpreadsheet,
  Inbox,
  Menu,
  Plus,
  ShieldCheck,
  X,
} from 'lucide-react';
import { api } from './lib/api';
import type { DashboardStats, Ticket } from './types/ticket';
import { DashboardView } from './components/DashboardView';
import { SubmitTicketView } from './components/SubmitTicketView';
import { TicketManagementView } from './components/TicketManagementView';
import { CsvUploadView } from './components/CsvUploadView';
import { TicketDetailView } from './components/TicketDetailView';
import { EvaluationView } from './components/EvaluationView';
import { ToastBanner, type ToastMessage } from './components/ToastBanner';

type ActivePage = 'dashboard' | 'submit' | 'tickets' | 'csv' | 'evaluation';

const NAV_ITEMS: Array<{
  id: ActivePage;
  label: string;
  icon: typeof BarChart3;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: BarChart3 },
  { id: 'submit', label: 'Submit Ticket', icon: Plus },
  { id: 'tickets', label: 'Ticket Management', icon: Inbox },
  { id: 'csv', label: 'CSV Upload', icon: FileSpreadsheet },
  { id: 'evaluation', label: 'AI Evaluation', icon: CheckSquare },
];

const PAGE_TITLES: Record<ActivePage, string> = {
  dashboard: 'Dashboard',
  submit: 'Submit Ticket',
  tickets: 'Ticket Management',
  csv: 'CSV Upload',
  evaluation: 'AI Evaluation',
};

export default function App() {
  const [activePage, setActivePage] = useState<ActivePage>('dashboard');
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [loadingSamples, setLoadingSamples] = useState(false);
  const [refreshSignal, setRefreshSignal] = useState(0);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const notify = useCallback((type: 'success' | 'error', text: string) => {
    setToast({ id: Date.now(), type, text });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  const fetchStats = useCallback(async () => {
    setStatsLoading(true);
    try {
      const data = await api.getDashboardStats();
      setStats(data);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to load dashboard statistics.');
    } finally {
      setStatsLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    fetchStats();
  }, [fetchStats, refreshSignal]);

  function refreshAll() {
    setRefreshSignal((n) => n + 1);
  }

  function navigateTo(page: ActivePage) {
    setSelectedTicket(null);
    setActivePage(page);
    setMobileMenuOpen(false);
  }

  async function handleQuickLoadSamples(count: number) {
    setLoadingSamples(true);
    try {
      const res = await api.loadSampleTickets(count);
      refreshAll();
      notify(
        res.failed === 0 ? 'success' : 'error',
        `Classified ${res.succeeded} sample tickets with Gemini AI${res.failed ? ` (${res.failed} failed)` : ''}.`
      );
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to load sample tickets.');
    } finally {
      setLoadingSamples(false);
    }
  }

  const breadcrumbCurrent = selectedTicket
    ? `Ticket ${selectedTicket.ticket_code}`
    : PAGE_TITLES[activePage];

  return (
    <div className="flex min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/50 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Dark Navy Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col bg-[#0F172A] text-slate-200 transition-transform lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-800 px-5">
          <button
            type="button"
            onClick={() => navigateTo('dashboard')}
            className="flex items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white">
              <ShieldCheck className="h-4 w-4" />
            </span>
            <span className="text-sm font-bold tracking-tight text-white whitespace-nowrap">
              TriageDesk
            </span>
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation menu"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-5" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = !selectedTicket && activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium whitespace-nowrap transition-colors ${
                  isActive
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-800 px-5 py-4 text-xs text-slate-400">
          <p className="font-medium text-slate-200">Support Triage System</p>
          <p className="mt-1 leading-relaxed">
            Human review required before sending any AI-suggested reply.
          </p>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="hidden text-slate-500 sm:inline whitespace-nowrap">
                Support Operations
              </span>
              <span className="hidden text-slate-300 sm:inline" aria-hidden="true">
                /
              </span>
              <span className="truncate font-semibold text-slate-900">{breadcrumbCurrent}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigateTo('submit')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-blue-700 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            New Ticket
          </button>
        </header>

        <main className="mx-auto w-full max-w-[1320px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {selectedTicket ? (
            <TicketDetailView
              ticket={selectedTicket}
              onBack={() => setSelectedTicket(null)}
              onUpdated={(updated) => {
                setSelectedTicket(updated);
                refreshAll();
              }}
              onDeleted={() => {
                setSelectedTicket(null);
                refreshAll();
              }}
              onNotify={notify}
            />
          ) : activePage === 'dashboard' ? (
            <DashboardView
              stats={stats}
              loading={statsLoading}
              loadingSamples={loadingSamples}
              onRefresh={refreshAll}
              onLoadSamples={handleQuickLoadSamples}
              onNavigateSubmit={() => navigateTo('submit')}
              onNavigateTickets={() => navigateTo('tickets')}
              onSelectTicket={(ticket) => setSelectedTicket(ticket)}
            />
          ) : activePage === 'submit' ? (
            <SubmitTicketView
              onTicketCreated={() => refreshAll()}
              onOpenTicket={(ticket) => setSelectedTicket(ticket)}
              onNotify={notify}
            />
          ) : activePage === 'tickets' ? (
            <TicketManagementView
              refreshSignal={refreshSignal}
              onSelectTicket={(ticket) => setSelectedTicket(ticket)}
              onNavigateSubmit={() => navigateTo('submit')}
            />
          ) : activePage === 'csv' ? (
            <CsvUploadView
              onBatchProcessed={() => refreshAll()}
              onSelectTicket={(ticket) => setSelectedTicket(ticket)}
              onNotify={notify}
            />
          ) : (
            <EvaluationView onNotify={notify} />
          )}
        </main>
      </div>

      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
