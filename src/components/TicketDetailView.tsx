import { useState } from 'react';
import { ArrowLeft, Check, Copy, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { TICKET_STATUSES, type Ticket, type TicketStatus } from '../types/ticket';
import { formatShortDate, getPriorityTextClass } from './DashboardView';

interface TicketDetailViewProps {
  ticket: Ticket;
  onBack: () => void;
  onUpdated: (ticket: Ticket) => void;
  onDeleted: (ticketId: number) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

export function TicketDetailView({
  ticket,
  onBack,
  onUpdated,
  onDeleted,
  onNotify,
}: TicketDetailViewProps) {
  const [copied, setCopied] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function handleStatusChange(nextStatus: TicketStatus) {
    if (nextStatus === ticket.status) return;
    setUpdatingStatus(true);
    try {
      const updated = await api.updateTicketStatus(ticket.id, nextStatus);
      onUpdated(updated);
      onNotify('success', `${ticket.ticket_code} marked as ${nextStatus}.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to update ticket status.');
    } finally {
      setUpdatingStatus(false);
    }
  }

  async function handleCopyReply() {
    try {
      await navigator.clipboard.writeText(ticket.suggested_reply);
      setCopied(true);
      onNotify('success', 'Suggested customer reply copied to clipboard.');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onNotify('error', 'Unable to access clipboard in this browser context.');
    }
  }

  async function handleDelete() {
    setDeleting(true);
    try {
      await api.deleteTicket(ticket.id);
      onDeleted(ticket.id);
      onNotify('success', `${ticket.ticket_code} deleted from SQLite.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to delete ticket.');
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </button>
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="font-mono font-semibold text-blue-700 tabular-nums">
                {ticket.ticket_code}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{formatShortDate(ticket.created_at)}</span>
            </div>
            <h1 className="mt-0.5 text-xl font-bold tracking-tight text-slate-900">
              {ticket.subject}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Segmented Status Selector */}
          <div className="flex items-center rounded-lg bg-slate-100 p-1">
            {TICKET_STATUSES.map((statusOption) => (
              <button
                key={statusOption}
                type="button"
                disabled={updatingStatus}
                onClick={() => handleStatusChange(statusOption)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  ticket.status === statusOption
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {statusOption}
              </button>
            ))}
          </div>

          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:border-red-200 hover:text-red-700 whitespace-nowrap"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </button>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={deleting}
                onClick={handleDelete}
                className="rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-700 whitespace-nowrap"
              >
                {deleting ? 'Deleting...' : 'Confirm Delete'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 whitespace-nowrap"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Main Content Column */}
        <div className="space-y-6 lg:col-span-8">
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-sm font-semibold text-slate-900">Original Customer Complaint</h2>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-medium text-slate-800">{ticket.customer_name}</span>
              {ticket.customer_email && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{ticket.customer_email}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{formatShortDate(ticket.created_at)}</span>
            </div>
            <p className="mt-4 whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
              {ticket.message}
            </p>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-sm font-semibold text-slate-900">AI-Generated Summary</h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-700">{ticket.summary}</p>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Suggested Customer Reply</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Drafted for human review only. Replies are never sent automatically to customers.
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopyReply}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4" />
                    Copied to Clipboard
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    Copy Suggested Reply
                  </>
                )}
              </button>
            </div>
            <div className="mt-4 whitespace-pre-wrap rounded-lg bg-slate-50 p-4 text-sm leading-relaxed text-slate-800">
              {ticket.suggested_reply}
            </div>
          </section>
        </div>

        {/* Triage Metadata Column */}
        <aside className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-4 h-fit">
          <h2 className="text-sm font-semibold text-slate-900">Triage Classification</h2>
          <dl className="mt-4 divide-y divide-slate-100 text-sm">
            <div className="flex items-center justify-between py-3">
              <dt className="text-slate-500">Category</dt>
              <dd className="font-medium text-slate-900">{ticket.category}</dd>
            </div>
            <div className="flex items-center justify-between py-3">
              <dt className="text-slate-500">Priority</dt>
              <dd className={getPriorityTextClass(ticket.priority)}>{ticket.priority}</dd>
            </div>
            <div className="flex items-center justify-between py-3">
              <dt className="text-slate-500">Sentiment</dt>
              <dd className="font-medium text-slate-900">{ticket.sentiment}</dd>
            </div>
            <div className="flex items-center justify-between py-3">
              <dt className="text-slate-500">Assigned Team</dt>
              <dd className="font-medium text-slate-900">{ticket.assigned_team}</dd>
            </div>
            <div className="flex items-center justify-between py-3">
              <dt className="text-slate-500">Workflow Status</dt>
              <dd className="font-medium text-slate-900">{ticket.status}</dd>
            </div>
            <div className="flex items-center justify-between py-3">
              <dt className="text-slate-500">Created Date</dt>
              <dd className="font-mono text-xs text-slate-700 tabular-nums">
                {formatShortDate(ticket.created_at)}
              </dd>
            </div>
          </dl>
        </aside>
      </div>
    </div>
  );
}
