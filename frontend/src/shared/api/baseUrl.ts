/** Address of the API when it lives on another domain (VITE_API_URL). Empty in development: Vite proxies to the backend. */
export const API_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '');
