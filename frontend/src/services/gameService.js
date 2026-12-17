import api from './api';

export const startGameRequest = async (roomCode, mapCenter) => {
  const { data } = await api.post(
    `/games/${encodeURIComponent(roomCode)}/start`,
    { mapCenter }
  );
  return data;
};

export const getGameStateRequest = async (roomCode) => {
  const { data } = await api.get(`/games/${encodeURIComponent(roomCode)}`);
  return data;
};

export const updateGameStateRequest = async (roomCode, status) => {
  const { data } = await api.patch(
    `/games/${encodeURIComponent(roomCode)}/state`,
    { status }
  );
  return data;
};

export const captureThiefRequest = async (roomCode, targetUserId) => {
  const { data } = await api.post(
    `/games/${encodeURIComponent(roomCode)}/capture`,
    { targetUserId }
  );
  return data;
};

export const devSimulatePhaseRequest = async (roomCode, action, extra = {}) => {
  if (!import.meta.env.DEV) {
    throw new Error('Development simulation is disabled in production.');
  }
  const { data } = await api.post(
    `/games/${encodeURIComponent(roomCode)}/dev-simulate`,
    { action, ...extra }
  );
  return data;
};
