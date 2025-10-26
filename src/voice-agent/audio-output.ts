/**
 * Audio Output Handler
 *
 * Plays audio chunks from OpenAI Realtime API to system speakers
 * Uses on-demand speaker creation to avoid buffer underflow warnings
 */

import Speaker from 'speaker';

/**
 * AudioOutputHandler class - manages speaker playback
 */
export class AudioOutputHandler {
  private speaker: typeof Speaker.prototype | null = null;
  private isPlaying = false;
  private destroyTimer: ReturnType<typeof setTimeout> | null = null;

  /**
   * Create speaker instance on demand
   */
  private createSpeaker(): void {
    if (this.speaker) return; // Already exists

    this.speaker = new Speaker({
      channels: 1, // Mono
      bitDepth: 16, // 16-bit
      sampleRate: 24000, // 24kHz (matches OpenAI Realtime API)
      signed: true, // Signed PCM16
    });

    this.speaker.on('open', () => {
      this.isPlaying = true;
      console.log('🔊 Audio output opened');
    });

    this.speaker.on('close', () => {
      this.isPlaying = false;
      console.log('🔇 Audio output closed');
    });
  }

  /**
   * Destroy speaker instance
   */
  private destroySpeaker(): void {
    if (!this.speaker) return;

    try {
      this.speaker.end();
      this.speaker = null;
      this.isPlaying = false;
    } catch (error) {
      console.error('Error closing speaker:', error);
    }
  }

  /**
   * Play an audio chunk (base64 PCM16 from API)
   */
  playChunk(base64Audio: string): void {
    try {
      // Cancel any pending destroy timer
      if (this.destroyTimer) {
        clearTimeout(this.destroyTimer);
        this.destroyTimer = null;
      }

      // Create speaker if needed
      this.createSpeaker();

      const audioBuffer = Buffer.from(base64Audio, 'base64');

      // Write to speaker (non-blocking)
      if (this.speaker) {
        this.speaker.write(audioBuffer);
      }
    } catch (error) {
      console.error('❌ Audio playback error:', error);
    }
  }

  /**
   * Signal that audio response is complete
   * Destroys speaker after a delay to allow final chunks to play
   */
  finishAudio(): void {
    // Destroy speaker after delay (allows final audio to finish)
    this.destroyTimer = setTimeout(() => {
      this.destroySpeaker();
      this.destroyTimer = null;
    }, 500); // 500ms delay for smooth playback
  }

  /**
   * Close the speaker immediately
   */
  close(): void {
    if (this.destroyTimer) {
      clearTimeout(this.destroyTimer);
      this.destroyTimer = null;
    }
    this.destroySpeaker();
  }

  /**
   * Check if speaker is open and playing
   */
  isActive(): boolean {
    return this.isPlaying;
  }
}
