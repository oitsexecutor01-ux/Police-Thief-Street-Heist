import api from './api';

export const createRoomRequest = async (payload) => {
  const { data } = await api.post('/rooms', {
    ...payload,
    maxPlayers: Number(payload.maxPlayers),
    policeMaxSize: Number(payload.policeMaxSize),
    thiefMaxSize: Number(payload.thiefMaxSize),
    gameDuration: Number(payload.gameDuration),
    mapRadius: Number(payload.mapRadius),
  });
  return data;
};

export const joinRoomRequest = async ({ roomCode }) => {
  const { data } = await api.post('/rooms/join', { roomCode });
  return data;
};

export const leaveRoomRequest = async (roomCode) => {
  const { data } = await api.post(
    `/rooms/${encodeURIComponent(roomCode)}/leave`
  );
  return data;
};

export const getMyRoomsRequest = async () => {
  const { data } = await api.get('/rooms/my-rooms');
  return data;
};

export const getPublicRoomsRequest = async () => {
  const { data } = await api.get('/rooms/public');
  return data;
};

export const getRoomByCodeRequest = async (roomCode) => {
  const { data } = await api.get(`/rooms/${encodeURIComponent(roomCode)}`);
  return data;
};

export const updateRoomSettingsRequest = async (roomCode, settings) => {
  const { data } = await api.patch(
    `/rooms/${encodeURIComponent(roomCode)}/settings`,
    settings
  );
  return data;
};

export const updatePlayerTeamRequest = async (roomCode, payload) => {
  const { data } = await api.patch(
    `/rooms/${encodeURIComponent(roomCode)}/team`,
    payload
  );
  return data;
};

export const validateGameReadyRequest = async (roomCode) => {
  const { data } = await api.post(
    `/rooms/${encodeURIComponent(roomCode)}/ready`
  );
  return data;
};

export const assignInitialLeaderRequest = async (roomCode, targetUserId) => {
  const { data } = await api.post(
    `/rooms/${encodeURIComponent(roomCode)}/leader`,
    { targetUserId }
  );
  return data;
};

export const randomizeTeamsRequest = async (roomCode) => {
  const { data } = await api.post(
    `/rooms/${encodeURIComponent(roomCode)}/randomize-teams`
  );
  return data;
};
