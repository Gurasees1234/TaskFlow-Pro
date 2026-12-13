import { apiClient } from './apiClient';

export const authService = {
  async register(payload) {
    const { data } = await apiClient.post('/auth/register', payload);
    return data;
  },
  async login(payload) {
    const { data } = await apiClient.post('/auth/login', payload);
    return data;
  },
  async verifyEmail(payload) {
    const body = typeof payload === 'string' ? { token: payload } : payload;
    const { data } = await apiClient.post('/auth/verify-email', body);
    return data;
  },
  async resendVerification(payload) {
    const { data } = await apiClient.post('/auth/resend-verification', payload);
    return data;
  },
  async logout() {
    const { data } = await apiClient.post('/auth/logout');
    return data;
  },
  async getProfile() {
    const { data } = await apiClient.get('/auth/profile');
    return data.user || data;
  },
  async updateProfile(payload) {
    const { data } = await apiClient.put('/auth/profile', payload);
    return data.user || data;
  },
  async changePassword(payload) {
    const { data } = await apiClient.put('/auth/change-password', payload);
    return data;
  },
};

