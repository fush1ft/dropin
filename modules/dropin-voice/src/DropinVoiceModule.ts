import { NativeModule, requireNativeModule } from 'expo';

import type { DropinVoiceModuleEvents, WakeWordStatus } from './DropinVoice.types';

declare class DropinVoiceModule extends NativeModule<DropinVoiceModuleEvents> {
  /** Starts the on-device "Hey DropIn" listener as a foreground service. Call while the app is on screen. */
  startListening(): Promise<void>;
  stopListening(): Promise<void>;
  /** Releases (true) or retakes (false) the microphone, e.g. while recording a command. */
  setPaused(paused: boolean): void;
  getStatus(): WakeWordStatus;
}

export default requireNativeModule<DropinVoiceModule>('DropinVoice');
