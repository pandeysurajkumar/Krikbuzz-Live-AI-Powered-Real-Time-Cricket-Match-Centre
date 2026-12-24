import { apiClient } from './client.js';

export const authApi = {
  signup: (payload) => apiClient.post('/auth/signup', payload).then((r) => r.data),
  login: (payload) => apiClient.post('/auth/login', payload).then((r) => r.data),
  me: () => apiClient.get('/auth/me').then((r) => r.data),
};

export const matchApi = {
  list: () => apiClient.get('/matches').then((r) => r.data),
  get: (id) => apiClient.get(`/matches/${id}`).then((r) => r.data),
  balls: (id, since = 0, limit = 300) =>
    apiClient.get(`/matches/${id}/balls`, { params: { since, limit } }).then((r) => r.data),
  stats: (id) => apiClient.get(`/matches/${id}/stats`).then((r) => r.data),
  leaderboard: (id) => apiClient.get(`/matches/${id}/leaderboard`).then((r) => r.data),
  myPredictions: (id) => apiClient.get(`/matches/${id}/predictions/me`).then((r) => r.data),
  submitPrediction: (id, payload) =>
    apiClient.post(`/matches/${id}/predictions`, payload).then((r) => r.data),
  chatHistory: (id, limit = 80) =>
    apiClient.get(`/matches/${id}/chat`, { params: { limit } }).then((r) => r.data),
  sendChat: (id, text) =>
    apiClient.post(`/matches/${id}/chat`, { text }).then((r) => r.data),
  ask: (id, question) =>
    apiClient.post(`/matches/${id}/ask`, { question }).then((r) => r.data),
  simulate: (id, event) =>
    apiClient.post(`/matches/${id}/simulate`, event ? { event } : {}).then((r) => r.data),
  adminStatus: () => apiClient.get('/admin/status').then((r) => r.data),
};
