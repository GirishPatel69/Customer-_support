import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { Database, Download, FileSpreadsheet, Loader2, Upload } from 'lucide-react';
import { api } from '../lib/api';
import type { CSVUploadResult, Ticket } from '../types/ticket';
import { getPriorityTextClass } from './DashboardView';

interface CsvUploadViewProps {
  onBatchProcessed: () => void;
  onSelectTicket: (ticket: Ticket) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

export function CsvUploadView({
  onBatchProcessed,
  onSelectTicket,
  onNotify,
}: CsvUploadViewProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [activeTaskLabel, setActiveTaskLabel] = useState('');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [result, setResult] = useState<CSVUploadResult | null>(null);

  function validateClientFile(file: File): string | null {
    if (!file.name.toLowerCase().endsWith('.csv')) {
      return 'Only .csv files are supported.';
    }
    if (file.size === 0) {
      return 'The selected CSV file is empty.';
    }
    if (file.size > 2 * 1024 * 1024) {
      return 'File exceeds the 2 MB maximum upload limit.';
    }
    return null;
  }

  function handleFileSelected(file: File | null) {
    setUploadError(null);
    if (!file) return;
    const err = validateClientFile(file);
    if (err) {
      setUploadError(err);
      setSelectedFile(null);
      return;
    }
    setSelectedFile(file);
  }

  function handleInputChange(e: ChangeEvent<HTMLInputElement>) {
    handleFileSelected(e.target.files?.[0] ?? null);
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    handleFileSelected(e.dataTransfer.files?.[0] ?? null);
  }

  async function handleUpload() {
    if (!selectedFile) return;
    setProcessing(true);
    setActiveTaskLabel(`Validating and classifying ${selectedFile.name}...`);
    setUploadError(null);
    try {
      const res = await api.uploadCsv(selectedFile);
      setResult(res);
      onBatchProcessed();
      onNotify(
        res.failed === 0 ? 'success' : 'error',
        `CSV processed: ${res.succeeded} succeeded, ${res.failed} failed.`
      );
      setSelectedFile(null);
      if (inputRef.current) inputRef.current.value = '';
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'CSV upload failed.';
      setUploadError(msg);
      onNotify('error', msg);
    } finally {
      setProcessing(false);
      setActiveTaskLabel('');
    }
  }

  async function handleLoadSample(count: number) {
    setProcessing(true);
    setActiveTaskLabel(`Analyzing ${count} sample tickets from data/sample_tickets.csv with Gemini AI...`);
    setUploadError(null);
    try {
      const res = await api.loadSampleTickets(count);
      setResult(res);
      onBatchProcessed();
      onNotify(
        res.failed === 0 ? 'success' : 'error',
        `Loaded sample dataset: ${res.succeeded} tickets classified, ${res.failed} failed.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load sample dataset.';
      setUploadError(msg);
      onNotify('error', msg);
    } finally {
      setProcessing(false);
      setActiveTaskLabel('');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Batch CSV Upload</h1>
          <p className="mt-1 text-sm text-slate-600">
            Upload a CSV of customer complaints for automated validation, Gemini triage, and SQLite
            storage.
          </p>
        </div>
        <a
          href={api.getSampleCsvUrl()}
          download="sample_tickets.csv"
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
        >
          <Download className="h-4 w-4 text-blue-600" />
          Download 40-Ticket Sample CSV
        </a>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Upload Dropzone */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
          <h2 className="text-base font-semibold text-slate-900">Upload CSV File</h2>
          <p className="mt-1 text-xs text-slate-500">
            Required column: <span className="font-mono font-medium text-slate-700">message</span> ·
            Optional columns:{' '}
            <span className="font-mono font-medium text-slate-700">customer</span>,{' '}
            <span className="font-mono font-medium text-slate-700">email</span>,{' '}
            <span className="font-mono font-medium text-slate-700">subject</span> · Max 2 MB / 200
            rows.
          </p>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            className={`mt-4 flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors ${
              dragging
                ? 'border-blue-500 bg-blue-50/50'
                : 'border-slate-300 bg-slate-50/50 hover:border-slate-400'
            }`}
          >
            <FileSpreadsheet className="h-9 w-9 text-slate-400" />
            <p className="mt-3 text-sm font-medium text-slate-800">
              {selectedFile ? selectedFile.name : 'Drag and drop a CSV file here'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {selectedFile
                ? `${(selectedFile.size / 1024).toFixed(1)} KB ready to process`
                : 'or choose a .csv file from your computer'}
            </p>
            <input
              ref={inputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={handleInputChange}
              className="sr-only"
              id="csv-file-input"
            />
            <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
              <label
                htmlFor="csv-file-input"
                className="cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                Choose CSV File
              </label>
              <button
                type="button"
                onClick={handleUpload}
                disabled={!selectedFile || processing}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
              >
                {processing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="h-4 w-4" />
                )}
                Process &amp; Classify CSV
              </button>
            </div>
          </div>

          {processing && (
            <div className="mt-4 flex items-center gap-3 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-blue-600" />
              <span>{activeTaskLabel}</span>
            </div>
          )}

          {uploadError && (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            >
              {uploadError}
            </div>
          )}
        </section>

        {/* Built-in Sample Dataset Loader */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
          <h2 className="text-base font-semibold text-slate-900">Built-In Sample Dataset</h2>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
            Includes 40 realistic customer complaints across fast-food chains, e-commerce stores,
            and fintech platforms covering all categories, priority tiers, and sentiments.
          </p>

          <div className="mt-5 space-y-3 border-t border-slate-100 pt-5">
            <button
              type="button"
              onClick={() => handleLoadSample(10)}
              disabled={processing}
              className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-left text-sm font-medium text-slate-900 hover:bg-slate-100 disabled:opacity-50"
            >
              <span className="inline-flex items-center gap-2.5">
                <Database className="h-4 w-4 text-blue-600" />
                Load &amp; Classify 10 Sample Tickets
              </span>
              <span className="font-mono text-xs text-slate-500">Fast demo</span>
            </button>

            <button
              type="button"
              onClick={() => handleLoadSample(40)}
              disabled={processing}
              className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-left text-sm font-medium text-slate-900 hover:bg-slate-100 disabled:opacity-50"
            >
              <span className="inline-flex items-center gap-2.5">
                <Database className="h-4 w-4 text-slate-700" />
                Load &amp; Classify All 40 Sample Tickets
              </span>
              <span className="font-mono text-xs text-slate-500">Full dataset</span>
            </button>
          </div>

          <p className="mt-4 text-xs leading-relaxed text-slate-500">
            Every sample ticket is sent through Gemini AI with strict validation before saving to
            SQLite—nothing is pre-labelled or hardcoded.
          </p>
        </section>
      </div>

      {/* Processing Results */}
      {result && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Rows Processed</p>
              <p className="mt-1.5 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {result.total_rows}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Successfully Classified</p>
              <p className="mt-1.5 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
                {result.succeeded}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Failed Rows</p>
              <p className="mt-1.5 font-mono text-2xl font-semibold text-red-700 tabular-nums">
                {result.failed}
              </p>
            </div>
          </div>

          {result.errors.length > 0 && (
            <section className="rounded-xl border border-red-200 bg-white">
              <div className="border-b border-red-100 px-5 py-3.5">
                <h3 className="text-sm font-semibold text-red-800">
                  Processing Errors ({result.errors.length})
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 text-xs font-medium text-slate-500">
                      <th className="px-5 py-2.5">CSV Row</th>
                      <th className="px-4 py-2.5">Customer</th>
                      <th className="px-5 py-2.5">Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {result.errors.map((err, idx) => (
                      <tr key={`${err.row}-${idx}`}>
                        <td className="px-5 py-2.5 font-mono text-xs text-slate-700 tabular-nums">
                          Row {err.row}
                        </td>
                        <td className="px-4 py-2.5 text-slate-800">{err.customer || '—'}</td>
                        <td className="px-5 py-2.5 text-red-700">{err.error}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {result.tickets.length > 0 && (
            <section className="rounded-xl border border-slate-200 bg-white">
              <div className="border-b border-slate-200 px-5 py-4">
                <h3 className="text-base font-semibold text-slate-900">
                  Classification Results ({result.tickets.length})
                </h3>
                <p className="text-xs text-slate-500">
                  Click any ticket to view its AI summary and human-review suggested reply.
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                      <th className="px-5 py-3">Ticket ID</th>
                      <th className="px-4 py-3">Customer</th>
                      <th className="px-4 py-3">Subject</th>
                      <th className="px-4 py-3">Category</th>
                      <th className="px-4 py-3">Priority</th>
                      <th className="px-4 py-3">Sentiment</th>
                      <th className="px-5 py-3">Assigned Team</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {result.tickets.map((ticket) => (
                      <tr
                        key={ticket.id}
                        onClick={() => onSelectTicket(ticket)}
                        className="cursor-pointer transition-colors hover:bg-slate-50"
                      >
                        <td className="px-5 py-3 font-mono text-xs font-semibold text-blue-700 tabular-nums whitespace-nowrap">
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
                        <td
                          className={`px-4 py-3 whitespace-nowrap ${getPriorityTextClass(ticket.priority)}`}
                        >
                          {ticket.priority}
                        </td>
                        <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                          {ticket.sentiment}
                        </td>
                        <td className="px-5 py-3 text-slate-600 whitespace-nowrap">
                          {ticket.assigned_team}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
