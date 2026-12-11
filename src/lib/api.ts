import type {
  CSVUploadResult,
  DashboardStats,
  EvaluationDatasetItem,
  EvaluationReport,
  Ticket,
  TicketStatus,
} from '../types/ticket';

const API_BASE = ((import.meta.env.VITE_API_BASE_URL as string | undefined) || '').replace(/\/+$/, '');

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, init);
  if (response.status === 204) {
    return undefined as T;
  }
  const contentType = response.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');
  const body = isJson ? await response.json() : await response.text();

  if (!response.ok) {
    const message =
      (typeof body === 'object' && body !== null && 'detail' in body && typeof body.detail === 'string'
        ? body.detail
        : typeof body === 'string' && body.trim()
          ? body
          : `Request failed with status ${response.status}`);
    throw new Error(message);
  }
  return body as T;
}

export const api = {
  getSampleCsvUrl(): string {
    return `${API_BASE}/api/sample-csv`;
  },

  getDashboardStats(): Promise<DashboardStats> {
    return request<DashboardStats>('/api/dashboard/stats');
  },

  listTickets(filters?: {
    search?: string;
    category?: string;
    priority?: string;
    team?: string;
    status?: string;
  }): Promise<Ticket[]> {
    const params = new URLSearchParams();
    if (filters?.search?.trim()) params.set('search', filters.search.trim());
    if (filters?.category && filters.category !== 'All') params.set('category', filters.category);
    if (filters?.priority && filters.priority !== 'All') params.set('priority', filters.priority);
    if (filters?.team && filters.team !== 'All') params.set('team', filters.team);
    if (filters?.status && filters.status !== 'All') params.set('status', filters.status);
    const qs = params.toString();
    return request<Ticket[]>(`/api/tickets${qs ? `?${qs}` : ''}`);
  },

  getTicket(id: number): Promise<Ticket> {
    return request<Ticket>(`/api/tickets/${id}`);
  },

  createTicket(payload: {
    customer_name: string;
    customer_email?: string;
    subject: string;
    message: string;
  }): Promise<Ticket> {
    return request<Ticket>('/api/tickets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },

  updateTicketStatus(id: number, status: TicketStatus): Promise<Ticket> {
    return request<Ticket>(`/api/tickets/${id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
  },

  deleteTicket(id: number): Promise<void> {
    return request<void>(`/api/tickets/${id}`, { method: 'DELETE' });
  },

  uploadCsv(file: File): Promise<CSVUploadResult> {
    const formData = new FormData();
    formData.append('file', file, file.name);
    return request<CSVUploadResult>('/api/tickets/upload-csv', {
      method: 'POST',
      body: formData,
    });
  },

  loadSampleTickets(count = 10): Promise<CSVUploadResult> {
    return request<CSVUploadResult>(`/api/tickets/load-sample?count=${encodeURIComponent(count)}`, {
      method: 'POST',
    });
  },

  getEvaluationDataset(): Promise<EvaluationDatasetItem[]> {
    return request<EvaluationDatasetItem[]>('/api/evaluation/dataset');
  },

  runEvaluation(limit = 20): Promise<EvaluationReport> {
    return request<EvaluationReport>(`/api/evaluation/run?limit=${encodeURIComponent(limit)}`, {
      method: 'POST',
    });
  },
};
