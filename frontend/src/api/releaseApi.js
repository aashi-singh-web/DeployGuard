import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  timeout: 90000,
  headers: {
    'Content-Type': 'application/json',
  },
});

/**
 * Extracts a human-readable error message from an Axios error response.
 */
export function getApiErrorMessage(error, fallback = 'Something went wrong. Please try again.') {
  const data = error?.response?.data;
  if (data?.details && Array.isArray(data.details) && data.details.length > 0) {
    return `${data.message}: ${data.details.join(', ')}`;
  }
  if (data?.message) {
    return data.message;
  }
  if (error?.message) {
    return error.message;
  }
  return fallback;
}

export async function fetchDashboardStats() {
  const { data } = await api.get('/releases/stats');
  return data.data;
}

export async function fetchChecklistPreview(releaseType, environment) {
  const { data } = await api.get('/releases/templates/preview', {
    params: { releaseType, environment },
  });
  return data.data;
}

export async function fetchReleases(filters = {}) {
  const params = {};
  if (filters.search?.trim()) params.search = filters.search.trim();
  if (filters.environment && filters.environment !== 'All') {
    params.environment = filters.environment;
  }
  if (filters.releaseType && filters.releaseType !== 'All') {
    params.releaseType = filters.releaseType;
  }
  if (filters.decision && filters.decision !== 'All') {
    params.decision = filters.decision;
  }
  if (filters.approved && filters.approved !== 'All') {
    params.approved = filters.approved;
  }

  const { data } = await api.get('/releases', { params });
  return data.data;
}

export async function fetchReleaseById(id) {
  const { data } = await api.get(`/releases/${id}`);
  return data.data;
}

export async function createAndScanRelease(payload) {
  const { data } = await api.post('/releases', payload);
  return data.data;
}

export async function rescanRepository(releaseId) {
  const { data } = await api.post(`/releases/${releaseId}/rescan`);
  return data;
}

export async function updateRelease(id, payload) {
  const { data } = await api.put(`/releases/${id}`, payload);
  return data.data;
}

export async function deleteRelease(id) {
  const { data } = await api.delete(`/releases/${id}`);
  return data;
}

export async function updateManualCheck(releaseId, itemId, payload) {
  const { data } = await api.patch(`/releases/${releaseId}/manual/${itemId}`, payload);
  return data.data;
}

export async function approveRelease(releaseId) {
  const { data } = await api.post(`/releases/${releaseId}/approve`);
  return data.data;
}

export const RELEASE_TYPES = [
  'Feature Release',
  'Bug Fix',
  'Database Migration',
  'Security Patch',
];

export const ENVIRONMENTS = ['Development', 'Staging', 'Production'];

export const DECISIONS = ['GO', 'REVIEW', 'NO-GO'];

export default api;
