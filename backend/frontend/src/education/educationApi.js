
import axios from 'axios';

const API_BASE = import.meta.env.DEV
  ? 'http://127.0.0.1:5001'
  : import.meta.env.VITE_EDUCATION_API_URL;

export const educationApi = axios.create({
  baseURL: API_BASE
    ? `${API_BASE.replace(/\/+$/, '')}/api/education`
    : undefined,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json'
  }
});

let educationToken = null;

export function setEducationToken(token) {
  educationToken = token;
}

export function clearEducationToken() {
  educationToken = null;
}

educationApi.interceptors.request.use((config) => {
  if (!API_BASE) {
    throw new Error('Education API URL is not configured');
  }

  if (educationToken) {
    config.headers.Authorization = `Bearer ${educationToken}`;
  }

  return config;
});

educationApi.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      clearEducationToken();
    }

    return Promise.reject(error);
  }
);

export default educationApi;
