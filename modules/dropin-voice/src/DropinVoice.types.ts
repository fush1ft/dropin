export type WakeWordEvent = {
  keyword: string;
  /** Milliseconds since the epoch. */
  timestamp: number;
  /** Detections since the app started. */
  count: number;
};

export type DropinVoiceModuleEvents = {
  onWakeWord: (event: WakeWordEvent) => void;
};

export type WakeWordStatus = {
  running: boolean;
  askAfterWake: boolean;
  detections: number;
  error: string | null;
};
