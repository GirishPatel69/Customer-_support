import { useEffect, useState } from 'react';
import { RotateCcw, Search } from 'lucide-react';
import { api } from '../lib/api';
import {
  SUPPORT_TEAMS,
  TICKET_CATEGORIES,
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  type Ticket,
} from '../types/ticket';
import { formatShortDate, getPriorityTextClass } from './DashboardView';

interface TicketManagementViewProps {
  refreshSignal: number;
  onSelectTicket: (ticket: Ticket) => void;
  onNavigateSubmit: () => void;
}

export function TicketManagementView({
  refreshSignal,
  onSelectTicket,
  onNavigateSubmit,
}: TicketManagementViewProps) {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [priority, setPriority] = useState('All');
  const [team, setTeam] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await api.listTickets({
          search,
          category,
          priority,
          team,
          status: statusFilter,
        });
        if (active) setTickets(data);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load tickets.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }, 180);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [search, category, priority, team, statusFilter, refreshSignal]);

  const hasFilters =
    search.trim().length > 0 ||
    category !== 'All' ||
    priority !== 'All' ||
    team !== 'All' ||
    statusFilter !== 'All';

  function resetFilters() {
    setSearch('');
    setCategory('All');
    setPriority('All');
    setTeam('All');
    setStatusFilter('All');
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Ticket Management</h1>
          <p className="mt-1 text-sm text-slate-600">
            Search, filter, and inspect every classified support ticket stored in SQLite.
          </p>
        </div>
        <p className="font-mono text-xs text-slate-500 tabular-nums">
          Showing {tickets.length} {tickets.length === 1 ? 'ticket' : 'tickets'}
        </p>
      </div>

      {/* Filter Toolbar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-12">
          <div className="relative lg:col-span-4">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ID, customer, subject, or message..."
              aria-label="Search tickets"
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            aria-label="Filter by category"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-600 focus:outline-none lg:col-span-2"
          >
            <option value="All">All Categories</option>
            {TICKET_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
            aria-label="Filter by priority"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-600 focus:outline-none lg:col-span-2"
          >
            <option value="All">All Priorities</option>
            {TICKET_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          <select
            value={team}
            onChange={(e) => setTeam(e.target.value)}
            aria-label="Filter by assigned team"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-600 focus:outline-none lg:col-span-2"
          >
            <option value="All">All Teams</option>
            {SUPPORT_TEAMS.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-2 lg:col-span-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by status"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-600 focus:outline-none"
            >
              <option value="All">All Statuses</option>
              {TICKET_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                title="Clear all filters"
                aria-label="Clear all filters"
                className="inline-flex shrink-0 items-center justify-center rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Ticket Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {error ? (
          <div className="p-8 text-center text-sm text-red-700">{error}</div>
        ) : loading ? (
          <div className="divide-y divide-slate-100 p-4">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="h-11 animate-pulse rounded bg-slate-100 my-2" />
            ))}
          </div>
        ) : tickets.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-base font-semibold text-slate-900">
              {hasFilters ? 'No tickets match your current filters' : 'No tickets recorded yet'}
            </p>
            <p className="mt-1.5 text-sm text-slate-500">
              {hasFilters
                ? 'Try clearing or broadening your search and filter criteria.'
                : 'Submit a new customer complaint or upload a CSV file to populate the queue.'}
            </p>
            <div className="mt-5 flex justify-center gap-3">
              {hasFilters ? (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
                >
                  Clear Filters
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onNavigateSubmit}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
                >
                  Submit Ticket
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1040px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                  <th className="px-4 py-3">Ticket ID</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Complaint</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Sentiment</th>
                  <th className="px-4 py-3">Assigned Team</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tickets.map((ticket) => (
                  <tr
                    key={ticket.id}
                    onClick={() => onSelectTicket(ticket)}
                    className="cursor-pointer transition-colors hover:bg-slate-50"
                  >
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-blue-700 tabular-nums whitespace-nowrap">
                      {ticket.ticket_code}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="font-medium text-slate-900">{ticket.customer_name}</div>
                      {ticket.customer_email && (
                        <div className="text-xs text-slate-500">{ticket.customer_email}</div>
                      )}
                    </td>
                    <td className="max-w-xs px-4 py-3">
                      <div className="truncate font-medium text-slate-900">{ticket.subject}</div>
                      <div className="truncate text-xs text-slate-500">{ticket.message}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                      {ticket.category}
                    </td>
                    <td
                      className={`px-4 py-3 whitespace-nowrap ${getPriorityTextClass(ticket.priority)}`}
                    >
                      {ticket.priority}
                    </td>
                    <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                      {ticket.sentiment}
                    </td>
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                      {ticket.assigned_team}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {formatShortDate(ticket.created_at)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`text-xs font-semibold ${
                          ticket.status === 'Resolved'
                            ? 'text-emerald-700'
                            : ticket.status === 'In Progress'
                              ? 'text-blue-700'
                              : 'text-slate-700'
                        }`}
                      >
                        {ticket.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
