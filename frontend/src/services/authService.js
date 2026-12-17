import api from './api';

export const registerRequest = async ({ username, email, password }) => {
  const { data } = await api.post('/auth/register', {
    username,
    email,
    password,
  });
  return data;
};

export const loginRequest = async ({ email, password }) => {
  const { data } = await api.post('/auth/login', { email, password });
  return data;
};

export const getMeRequest = async () => {
  const { data } = await api.get('/auth/me');
  return data;
};
