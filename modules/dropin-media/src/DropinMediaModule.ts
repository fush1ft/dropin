import { NativeModule, requireNativeModule } from 'expo';

import type { MediaAction } from './DropinMedia.types';

declare class DropinMediaModule extends NativeModule {
  /** Sends a system media key to the app that is currently playing (e.g. Spotify). */
  sendMediaKey(action: MediaAction): Promise<void>;
  /** True while any app is playing music. */
  isMusicActive(): boolean;
}

export default requireNativeModule<DropinMediaModule>('DropinMedia');
