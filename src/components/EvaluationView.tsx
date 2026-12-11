import { useEffect, useState } from 'react';
import { Check, Loader2, Play, X } from 'lucide-react';
import { api } from '../lib/api';
import type { EvaluationDatasetItem, EvaluationReport } from '../types/ticket';

interface EvaluationViewProps {
  onNotify: (type: 'success' | 'error', text: string) => void;
}

export function EvaluationView({ onNotify }: EvaluationViewProps) {
  const [dataset, setDataset] = useState<EvaluationDatasetItem[]>([]);
  const [loadingDataset, setLoadingDataset] = useState(true);
  const [running, setRunning] = useState(false);
  const [report, setReport] = useState<EvaluationReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api
      .getEvaluationDataset()
      .then((items) => {
        if (active) setDataset(items);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load evaluation dataset.');
        }
      })
      .finally(() => {
        if (active) setLoadingDataset(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function runBenchmark(limit: number) {
    setRunning(true);
    setError(null);
    try {
      const res = await api.runEvaluation(limit);
      setReport(res);
      onNotify(
        'success',
        `Completed live AI evaluation on ${res.total_tested} labelled tickets (${res.overall_accuracy}% overall accuracy).`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Evaluation run failed.';
      setError(msg);
      onNotify('error', msg);
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            AI Accuracy Evaluation
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Benchmark live Gemini classifications against 20 manually labelled test tickets. Scores
            are computed directly from real predictions, never hardcoded.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={running || loadingDataset}
            onClick={() => runBenchmark(5)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Play className="h-4 w-4 text-blue-600" />
            Quick Test (5 Tickets)
          </button>
          <button
            type="button"
            disabled={running || loadingDataset}
            onClick={() => runBenchmark(20)}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {running ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Running Live Evaluation...
              </>
            ) : (
              <>
                <Play className="h-4 w-4" />
                Run Full Evaluation (20 Tickets)
              </>
            )}
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-800"
        >
          {error}
        </div>
      )}

      {report && (
        <div className="space-y-6">
          {/* Calculated Accuracy Metrics */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Overall Accuracy</p>
              <p className="mt-2 font-mono text-3xl font-semibold text-blue-700 tabular-nums">
                {report.overall_accuracy}%
              </p>
              <p className="mt-1 text-xs text-slate-500 tabular-nums">
                {report.succeeded}/{report.total_tested} evaluated
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Category Accuracy</p>
              <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {report.category_accuracy}%
              </p>
              <p className="mt-1 text-xs text-slate-500">6-class exact match</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Priority Accuracy</p>
              <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {report.priority_accuracy}%
              </p>
              <p className="mt-1 text-xs text-slate-500">P1 to P4 exact match</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Sentiment Accuracy</p>
              <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {report.sentiment_accuracy}%
              </p>
              <p className="mt-1 text-xs text-slate-500">5-class tone match</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Team Assignment</p>
              <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {report.team_accuracy}%
              </p>
              <p className="mt-1 text-xs text-slate-500">Rule-verified routing</p>
            </div>
          </div>

          {/* Methodology & Limitations */}
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-semibold text-slate-900">
              Accuracy Formula &amp; Limitations
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              {report.methodology_note}
            </p>
          </div>

          {/* Detailed Prediction Comparison Table */}
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                Predicted vs. Expected Comparison
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                    <th className="px-4 py-3">Case</th>
                    <th className="px-4 py-3">Complaint</th>
                    <th className="px-4 py-3">Category (Exp / Pred)</th>
                    <th className="px-4 py-3">Priority (Exp / Pred)</th>
                    <th className="px-4 py-3">Sentiment (Exp / Pred)</th>
                    <th className="px-4 py-3">Team (Exp / Pred)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.results.map((row) => (
                    <tr key={row.id} className="align-top">
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-700 whitespace-nowrap">
                        {row.id}
                      </td>
                      <td className="max-w-xs px-4 py-3">
                        <div className="font-medium text-slate-900">{row.subject}</div>
                        <div className="mt-0.5 line-clamp-2 text-xs text-slate-500">
                          {row.message}
                        </div>
                        {row.error && (
                          <div className="mt-1 text-xs font-medium text-red-700">{row.error}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <MatchCell
                          matched={row.category_match}
                          expected={row.expected_category}
                          predicted={row.predicted_category}
                        />
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <MatchCell
                          matched={row.priority_match}
                          expected={row.expected_priority}
                          predicted={row.predicted_priority}
                        />
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <MatchCell
                          matched={row.sentiment_match}
                          expected={row.expected_sentiment}
                          predicted={row.predicted_sentiment}
                        />
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <MatchCell
                          matched={row.team_match}
                          expected={row.expected_team}
                          predicted={row.predicted_team}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* Ground-Truth Benchmark Dataset Preview */}
      {!report && (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="text-base font-semibold text-slate-900">
              Manually Labelled Benchmark Dataset ({dataset.length} Tickets)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Stored in <span className="font-mono">data/evaluation_dataset.json</span>. Click
              &ldquo;Run Full Evaluation&rdquo; above to measure real Gemini accuracy.
            </p>
          </div>
          {loadingDataset ? (
            <div className="p-6 text-sm text-slate-500">Loading benchmark dataset...</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[920px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500">
                    <th className="px-4 py-3">Case</th>
                    <th className="px-4 py-3">Complaint</th>
                    <th className="px-4 py-3">Expected Category</th>
                    <th className="px-4 py-3">Expected Priority</th>
                    <th className="px-4 py-3">Expected Sentiment</th>
                    <th className="px-4 py-3">Expected Team</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {dataset.map((item) => (
                    <tr key={item.id}>
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-700 whitespace-nowrap">
                        {item.id}
                      </td>
                      <td className="max-w-sm px-4 py-3">
                        <div className="font-medium text-slate-900">{item.subject}</div>
                        <div className="truncate text-xs text-slate-500">{item.message}</div>
                      </td>
                      <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                        {item.expected_category}
                      </td>
                      <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                        {item.expected_priority}
                      </td>
                      <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                        {item.expected_sentiment}
                      </td>
                      <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                        {item.expected_team}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function MatchCell({
  matched,
  expected,
  predicted,
}: {
  matched: boolean;
  expected: string;
  predicted: string | null;
}) {
  return (
    <div className="space-y-0.5 text-xs">
      <div className="flex items-center gap-1.5">
        {matched ? (
          <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
        ) : (
          <X className="h-3.5 w-3.5 shrink-0 text-red-600" />
        )}
        <span className={matched ? 'font-medium text-emerald-700' : 'font-semibold text-red-700'}>
          {predicted ?? 'Failed'}
        </span>
      </div>
      {!matched && <div className="pl-5 text-slate-500">Expected: {expected}</div>}
    </div>
  );
}
