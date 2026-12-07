export const MATCH_MODES = {
  BREED_TARGET: 'breed_target',
  FREESTYLE: 'freestyle',
  ROULETTE: 'roulette'
};

export const ROOM_STATES = {
  LOBBY: 'lobby',
  COUNTDOWN: 'countdown',
  ROUND_OVER: 'round_over',
  FIGHTING: 'fighting',
  FINISHED: 'finished'
};

export const DEFAULT_ROUND_SECONDS = 30;
export const KO_BALANCE_THRESHOLD = 96; // P1 wins immediately at >=96, P2 at <=4
export const COUNTDOWN_SECONDS = 3;
export const ROUND_OVER_SECONDS = 3;
export const FEVER_TIME_SECONDS = 10;
export const FEVER_MULTIPLIER = 1.5;

export const MSG = {
  // Client -> Server
  CREATE_ROOM: 'create_room',
  JOIN_ROOM: 'join_room',
  REJOIN_ROOM: 'rejoin_room',
  LEAVE_ROOM: 'leave_room',
  UPDATE_PLAYER: 'update_player',
  SET_SETTINGS: 'set_settings',
  SET_READY: 'set_ready',
  BARK_TELEMETRY: 'bark_telemetry',
  SEND_EMOTE: 'send_emote',
  SPECTATOR_CHEER: 'spectator_cheer',
  REMATCH: 'rematch',
  RTC_SIGNAL: 'rtc_signal',
  PING: 'ping',

  // Server -> Client
  ROOM_STATE: 'room_state',
  OPPONENT_BARK: 'opponent_bark',
  EMOTE_EVENT: 'emote_event',
  CHEER_EVENT: 'cheer_event',
  MATCH_RESULT: 'match_result',
  ERROR: 'error',
  PONG: 'pong'
};
