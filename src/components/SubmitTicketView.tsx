import { useState, type FormEvent } from 'react';
import { Check, Copy, ExternalLink, Loader2, Send } from 'lucide-react';
import { api } from '../lib/api';
import type { Ticket } from '../types/ticket';
import { getPriorityTextClass } from './DashboardView';

interface SubmitTicketViewProps {
  onTicketCreated: (ticket: Ticket) => void;
  onOpenTicket: (ticket: Ticket) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

const EXAMPLE_COMPLAINTS = [
  {
    label: 'Fintech Fraud Alert',
    customer_name: 'Marcus Vance',
    customer_email: 'marcus.vance@example.com',
    subject: 'Unauthorized $4,800 transfer from wallet',
    message:
      'Someone logged into my fintech wallet from an unrecognized device overseas and initiated a $4,800 wire transfer I never authorized. Please lock my account immediately and investigate.',
  },
  {
    label: 'E-Commerce Duplicate Charge',
    customer_name: 'Elena Rostova',
    customer_email: 'elena.rostova@example.com',
    subject: 'Charged twice for order #EC-44910',
    message:
      'I placed one order for $64.50 yesterday on your online store, but my Visa statement shows two identical charges of $64.50. Please review why I was billed twice.',
  },
  {
    label: 'Fast-Food Missing Items',
    customer_name: 'Priya Nair',
    customer_email: 'priya.nair@example.com',
    subject: 'Cold burgers and missing fries on delivery',
    message:
      'Our family delivery arrived 45 minutes late. All three burgers were cold and both large fries were completely missing from the sealed bag.',
  },
];

export function SubmitTicketView({
  onTicketCreated,
  onOpenTicket,
  onNotify,
}: SubmitTicketViewProps) {
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [createdTicket, setCreatedTicket] = useState<Ticket | null>(null);
  const [copied, setCopied] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);

    if (customerName.trim().length < 1) {
      setFormError('Please enter the customer name.');
      return;
    }
    if (subject.trim().length < 2) {
      setFormError('Please enter a complaint subject (at least 2 characters).');
      return;
    }
    if (message.trim().length < 10) {
      setFormError('Please provide at least 10 characters describing the complaint.');
      return;
    }

    setSubmitting(true);
    try {
      const ticket = await api.createTicket({
        customer_name: customerName.trim(),
        customer_email: customerEmail.trim() || undefined,
        subject: subject.trim(),
        message: message.trim(),
      });
      setCreatedTicket(ticket);
      onTicketCreated(ticket);
      onNotify('success', `Ticket ${ticket.ticket_code} classified and routed to ${ticket.assigned_team}.`);
      setCustomerName('');
      setCustomerEmail('');
      setSubject('');
      setMessage('');
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Unable to analyze ticket right now.';
      setFormError(errMsg);
      onNotify('error', errMsg);
    } finally {
      setSubmitting(false);
    }
  }

  function applyExample(example: (typeof EXAMPLE_COMPLAINTS)[number]) {
    setCustomerName(example.customer_name);
    setCustomerEmail(example.customer_email);
    setSubject(example.subject);
    setMessage(example.message);
    setFormError(null);
  }

  async function handleCopyReply(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      onNotify('success', 'Suggested reply copied to clipboard for human review.');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onNotify('error', 'Clipboard copy was blocked by your browser.');
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Submit Support Ticket</h1>
        <p className="mt-1 text-sm text-slate-600">
          Enter a customer complaint for live Gemini AI classification, priority scoring, team
          routing, and human-reviewed reply drafting.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7"
        >
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <h2 className="text-base font-semibold text-slate-900">Customer Complaint Form</h2>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-slate-500">Prefill example:</span>
              {EXAMPLE_COMPLAINTS.map((example) => (
                <button
                  key={example.label}
                  type="button"
                  onClick={() => applyExample(example)}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                >
                  {example.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="customer-name"
                  className="mb-1.5 block text-sm font-medium text-slate-700"
                >
                  Customer Name <span className="text-red-600">*</span>
                </label>
                <input
                  id="customer-name"
                  type="text"
                  required
                  maxLength={120}
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="e.g. Jordan Rivera"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <div>
                <label
                  htmlFor="customer-email"
                  className="mb-1.5 block text-sm font-medium text-slate-700"
                >
                  Customer Email <span className="text-xs font-normal text-slate-400">(Optional)</span>
                </label>
                <input
                  id="customer-email"
                  type="email"
                  maxLength={254}
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="jordan@example.com"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>
            </div>

            <div>
              <label htmlFor="subject" className="mb-1.5 block text-sm font-medium text-slate-700">
                Complaint Subject <span className="text-red-600">*</span>
              </label>
              <input
                id="subject"
                type="text"
                required
                maxLength={200}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Brief summary of the issue"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="description" className="text-sm font-medium text-slate-700">
                  Complaint Description <span className="text-red-600">*</span>
                </label>
                <span className="font-mono text-xs text-slate-400 tabular-nums">
                  {message.length} / 5000
                </span>
              </div>
              <textarea
                id="description"
                required
                rows={6}
                maxLength={5000}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Describe what happened, including order numbers, billing symptoms, or error messages..."
                className="w-full resize-y rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            {formError && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
              >
                {formError}
              </div>
            )}

            <div className="flex items-center justify-between gap-4 pt-2">
              <p className="text-xs text-slate-500">
                Input is validated on the server and treated strictly as untrusted data by Gemini AI.
              </p>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Analyzing with Gemini...
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" />
                    Submit &amp; Analyze Ticket
                  </>
                )}
              </button>
            </div>
          </div>
        </form>

        {/* Live AI Classification Output Panel */}
        <aside className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
          <div className="border-b border-slate-100 pb-4">
            <h2 className="text-base font-semibold text-slate-900">AI Triage Output</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Validated against permitted categories, priorities, sentiments, and team rules.
            </p>
          </div>

          {!createdTicket ? (
            <div className="py-12 text-center">
              <p className="text-sm font-medium text-slate-700">Ready for classification</p>
              <p className="mx-auto mt-1.5 max-w-xs text-xs leading-relaxed text-slate-500">
                Submit a complaint on the left to inspect its structured Gemini output, verified
                support team assignment, and draft reply.
              </p>
            </div>
          ) : (
            <div className="mt-5 space-y-5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                  {createdTicket.ticket_code}
                </span>
                <button
                  type="button"
                  onClick={() => onOpenTicket(createdTicket)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:text-blue-700 whitespace-nowrap"
                >
                  Open full details
                  <ExternalLink className="h-3.5 w-3.5" />
                </button>
              </div>

              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-y border-slate-100 py-4 text-sm">
                <div>
                  <dt className="text-xs text-slate-500">Category</dt>
                  <dd className="mt-0.5 font-medium text-slate-900">{createdTicket.category}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Priority</dt>
                  <dd className={`mt-0.5 ${getPriorityTextClass(createdTicket.priority)}`}>
                    {createdTicket.priority}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Sentiment</dt>
                  <dd className="mt-0.5 font-medium text-slate-900">{createdTicket.sentiment}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Assigned Team</dt>
                  <dd className="mt-0.5 font-medium text-slate-900">
                    {createdTicket.assigned_team}
                  </dd>
                </div>
              </dl>

              <div>
                <h3 className="text-xs font-semibold text-slate-500">AI Summary</h3>
                <p className="mt-1 text-sm leading-relaxed text-slate-800">
                  {createdTicket.summary}
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-slate-500">
                    Suggested Reply (Human Review Required)
                  </h3>
                  <button
                    type="button"
                    onClick={() => handleCopyReply(createdTicket.suggested_reply)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy Reply
                      </>
                    )}
                  </button>
                </div>
                <p className="mt-2 whitespace-pre-wrap rounded-lg bg-slate-50 p-3.5 text-sm leading-relaxed text-slate-800">
                  {createdTicket.suggested_reply}
                </p>
                <p className="mt-2 text-xs text-slate-500">
                  Replies are never sent automatically. Review and verify details before sending.
                </p>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
