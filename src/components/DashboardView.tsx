import { useMemo } from 'react';
import type { ChartConfiguration } from 'chart.js';
import { ArrowRight, Database, Loader2, Plus, RefreshCw } from 'lucide-react';
import type { DashboardStats, Ticket, TicketPriority } from '../types/ticket';
import { ChartCanvas } from './ChartCanvas';

interface DashboardViewProps {
  stats: DashboardStats | null;
  loading: boolean;
  loadingSamples: boolean;
  onRefresh: () => void;
  onLoadSamples: (count: number) => void;
  onNavigateSubmit: () => void;
  onNavigateTickets: () => void;
  onSelectTicket: (ticket: Ticket) => void;
}

export function getPriorityTextClass(priority: TicketPriority): string {
  switch (priority) {
    case 'P1 - Critical':
      return 'font-semibold text-red-700';
    case 'P2 - High':
      return 'font-semibold text-amber-700';
    case 'P3 - Medium':
      return 'font-medium text-blue-700';
    case 'P4 - Low':
      return 'font-medium text-slate-600';
  }
}

export function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function DashboardView({
  stats,
  loading,
  loadingSamples,
  onRefresh,
  onLoadSamples,
  onNavigateSubmit,
  onNavigateTickets,
  onSelectTicket,
}: DashboardViewProps) {
  const categoryChartConfig = useMemo<ChartConfiguration>(
    () => ({
      type: 'bar',
      data: {
        labels: (stats?.by_category ?? []).map((item) => item.label),
        datasets: [
          {
            label: 'Tickets',
            data: (stats?.by_category ?? []).map((item) => item.count),
            backgroundColor: '#2563EB',
            borderRadius: 6,
            maxBarThickness: 28,
          },
        ],
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#0F172A',
            padding: 10,
            cornerRadius: 8,
          },
        },
        scales: {
          x: {
            beginAtZero: true,
            ticks: { precision: 0, color: '#64748B', font: { family: 'JetBrains Mono', size: 11 } },
            grid: { color: '#F1F5F9' },
          },
          y: {
            ticks: { color: '#334155', font: { family: 'Plus Jakarta Sans', size: 12 } },
            grid: { display: false },
          },
        },
      },
    }),
    [stats]
  );

  const priorityChartConfig = useMemo<ChartConfiguration>(
    () => ({
      type: 'bar',
      data: {
        labels: (stats?.by_priority ?? []).map((item) => item.label),
        datasets: [
          {
            label: 'Tickets',
            data: (stats?.by_priority ?? []).map((item) => item.count),
            backgroundColor: ['#DC2626', '#D97706', '#2563EB', '#64748B'],
            borderRadius: 6,
            maxBarThickness: 44,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#0F172A',
            padding: 10,
            cornerRadius: 8,
          },
        },
        scales: {
          y: {
            beginAtZero: true,
            ticks: { precision: 0, color: '#64748B', font: { family: 'JetBrains Mono', size: 11 } },
            grid: { color: '#F1F5F9' },
          },
          x: {
            ticks: { color: '#334155', font: { family: 'Plus Jakarta Sans', size: 12 } },
            grid: { display: false },
          },
        },
      },
    }),
    [stats]
  );

  const sentimentChartConfig = useMemo<ChartConfiguration>(
    () => ({
      type: 'doughnut',
      data: {
        labels: (stats?.by_sentiment ?? []).map((item) => item.label),
        datasets: [
          {
            data: (stats?.by_sentiment ?? []).map((item) => item.count),
            backgroundColor: ['#DC2626', '#EA580C', '#64748B', '#16A34A', '#2563EB'],
            borderWidth: 2,
            borderColor: '#FFFFFF',
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '62%',
        plugins: {
          legend: {
            position: 'right',
            labels: {
              usePointStyle: true,
              boxWidth: 8,
              padding: 14,
              color: '#334155',
              font: { family: 'Plus Jakarta Sans', size: 12 },
            },
          },
          tooltip: {
            backgroundColor: '#0F172A',
            padding: 10,
            cornerRadius: 8,
          },
        },
      },
    }),
    [stats]
  );

  const teamChartConfig = useMemo<ChartConfiguration>(
    () => ({
      type: 'bar',
      data: {
        labels: (stats?.by_team ?? []).map((item) => item.label.replace(' Team', '')),
        datasets: [
          {
            label: 'Assigned Tickets',
            data: (stats?.by_team ?? []).map((item) => item.count),
            backgroundColor: '#0F172A',
            borderRadius: 6,
            maxBarThickness: 36,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#0F172A',
            padding: 10,
            cornerRadius: 8,
          },
        },
        scales: {
          y: {
            beginAtZero: true,
            ticks: { precision: 0, color: '#64748B', font: { family: 'JetBrains Mono', size: 11 } },
            grid: { color: '#F1F5F9' },
          },
          x: {
            ticks: { color: '#334155', font: { family: 'Plus Jakarta Sans', size: 11 } },
            grid: { display: false },
          },
        },
      },
    }),
    [stats]
  );

  if (loading && !stats) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white p-5" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white p-5" />
          <div className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white p-5" />
        </div>
      </div>
    );
  }

  const total = stats?.total_tickets ?? 0;
  const highPriority = stats?.high_priority_tickets ?? 0;
  const highPriorityPct = total > 0 ? Math.round((highPriority / total) * 100) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Support Triage Overview
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Live SQLite analytics updated automatically as Gemini classifies incoming complaints.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => onLoadSamples(10)}
            disabled={loadingSamples}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {loadingSamples ? (
              <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
            ) : (
              <Database className="h-4 w-4 text-blue-600" />
            )}
            {loadingSamples ? 'Analyzing 10 Samples...' : 'Load 10 Sample Tickets'}
          </button>
        </div>
      </div>

      {/* KPI Metric Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Total Tickets</p>
          <p className="mt-2 font-mono text-3xl font-semibold text-slate-900 tabular-nums">
            {total}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">Persisted in SQLite database</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">High Priority (P1 &amp; P2)</p>
          <p className="mt-2 font-mono text-3xl font-semibold text-red-700 tabular-nums">
            {highPriority}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {stats?.critical_tickets ?? 0} Critical · {highPriorityPct}% of volume
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Open Queue</p>
          <p className="mt-2 font-mono text-3xl font-semibold text-blue-700 tabular-nums">
            {stats?.open_tickets ?? 0}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">Awaiting agent review</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Resolved Tickets</p>
          <p className="mt-2 font-mono text-3xl font-semibold text-emerald-700 tabular-nums">
            {stats?.resolved_tickets ?? 0}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">Completed with human review</p>
        </div>
      </div>

      {total === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
          <h2 className="text-lg font-semibold text-slate-900">
            No support tickets in the database yet
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm text-slate-600">
            All dashboard charts and counts are calculated directly from live SQLite records. Submit
            a complaint or load sample tickets to see Gemini AI classify, prioritize, and route them
            in real time.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onLoadSamples(10)}
              disabled={loadingSamples}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60 whitespace-nowrap"
            >
              {loadingSamples ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Database className="h-4 w-4" />
              )}
              {loadingSamples ? 'Classifying Sample Tickets...' : 'Load & Analyze 10 Sample Tickets'}
            </button>
            <button
              type="button"
              onClick={onNavigateSubmit}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              Submit First Ticket
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* 2x2 Interactive Chart.js Analytics Grid */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="mb-4 flex items-baseline justify-between">
                <h2 className="text-base font-semibold text-slate-900">
                  Ticket Volume by Category
                </h2>
                <span className="text-xs text-slate-500">6 taxonomy classes</span>
              </div>
              <ChartCanvas
                config={categoryChartConfig}
                heightClass="h-64"
                ariaLabel="Ticket volume by category bar chart"
              />
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="mb-4 flex items-baseline justify-between">
                <h2 className="text-base font-semibold text-slate-900">
                  Ticket Volume by Priority
                </h2>
                <span className="text-xs text-slate-500">P1 Critical to P4 Low</span>
              </div>
              <ChartCanvas
                config={priorityChartConfig}
                heightClass="h-64"
                ariaLabel="Ticket volume by priority bar chart"
              />
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="mb-4 flex items-baseline justify-between">
                <h2 className="text-base font-semibold text-slate-900">
                  Customer Sentiment Distribution
                </h2>
                <span className="text-xs text-slate-500">Detected tone breakdown</span>
              </div>
              <ChartCanvas
                config={sentimentChartConfig}
                heightClass="h-64"
                ariaLabel="Customer sentiment distribution doughnut chart"
              />
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="mb-4 flex items-baseline justify-between">
                <h2 className="text-base font-semibold text-slate-900">
                  Team-Wise Ticket Distribution
                </h2>
                <span className="text-xs text-slate-500">Verified routing queue</span>
              </div>
              <ChartCanvas
                config={teamChartConfig}
                heightClass="h-64"
                ariaLabel="Team-wise ticket distribution bar chart"
              />
            </section>
          </div>

          {/* Recent Tickets */}
          <section className="rounded-xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Recent Tickets</h2>
                <p className="text-xs text-slate-500">
                  Latest AI-triaged complaints stored in SQLite. Click any row to inspect details.
                </p>
              </div>
              <button
                type="button"
                onClick={onNavigateTickets}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 hover:text-blue-700 whitespace-nowrap shrink-0"
              >
                View all tickets
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="px-5 py-3">Ticket ID</th>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Subject</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Priority</th>
                    <th className="px-4 py-3">Assigned Team</th>
                    <th className="px-5 py-3 text-right">Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(stats?.recent_tickets ?? []).map((ticket) => (
                    <tr
                      key={ticket.id}
                      onClick={() => onSelectTicket(ticket)}
                      className="cursor-pointer transition-colors hover:bg-slate-50"
                    >
                      <td className="px-5 py-3 font-mono text-xs font-medium text-slate-700 tabular-nums whitespace-nowrap">
                        {ticket.ticket_code}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900 whitespace-nowrap">
                        {ticket.customer_name}
                      </td>
                      <td className="max-w-xs truncate px-4 py-3 text-slate-700">
                        {ticket.subject}
                      </td>
                      <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                        {ticket.category}
                      </td>
                      <td className={`px-4 py-3 whitespace-nowrap ${getPriorityTextClass(ticket.priority)}`}>
                        {ticket.priority}
                      </td>
                      <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                        {ticket.assigned_team}
                      </td>
                      <td className="px-5 py-3 text-right font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                        {formatShortDate(ticket.created_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
