// LG Magic Remote / webOS key codes (KeyboardEvent.keyCode).
export const KEYS = {
  LEFT: 37,
  UP: 38,
  RIGHT: 39,
  DOWN: 40,
  ENTER: 13, // OK / wheel click
  BACK: 461, // only delivered to the page when appinfo.json sets disableBackHistoryAPI
  ESCAPE: 27, // stands in for Back in a desktop browser
  RED: 403,
  GREEN: 404,
  YELLOW: 405,
  BLUE: 406,
  PLAY: 415,
  PAUSE: 19,
  STOP: 413,
  REWIND: 412,
  FAST_FORWARD: 417,
  CHANNEL_UP: 33,
  CHANNEL_DOWN: 34,
  INFO: 457,
} as const;
