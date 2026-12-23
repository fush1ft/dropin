import { NativeModule, requireNativeModule } from 'expo';

import type { DropinVoiceModuleEvents, WakeWordStatus } from './DropinVoice.types';

declare class DropinVoiceModule extends NativeModule<DropinVoiceModuleEvents> {
  /** Starts the on-device "Hey DropIn" listener as a foreground service. Call while the app is on screen. */
  startListening(): Promise<void>;
  stopListening(): Promise<void>;
  /** After the wake word, record a question and hand it to the "DropInQuestion" headless task. */
  setAskAfterWake(enabled: boolean): void;
  getStatus(): WakeWordStatus;
}

export default requireNativeModule<DropinVoiceModule>('DropinVoice');
