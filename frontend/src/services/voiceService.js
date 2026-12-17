import api from './api';

export const requestVoiceToken = async (roomCode) => {
  const { data } = await api.post(
    `/voice/${encodeURIComponent(roomCode)}/token`
  );
  return data;
};
