/**
 * Screen Capture Module
 *
 * Captures screen at specified FPS and publishes frame events to the data bus.
 */

import screenshot from 'screenshot-desktop';
import { DataBus } from '../data-bus/index.ts';
import { createFrameEvent } from '../data-bus/events.ts';
import { imageToBase64DataUrl, compareFrames } from './encoder.ts';
import type { Config } from '../types.ts';

export class ScreenCapture {
  private intervalId: ReturnType<typeof setInterval> | null = null;
  private frameSequence = 0;
  private isRunning = false;
  private lastFrame: Buffer | null = null;
  private lastPublishTime = 0;
  private lastPeriodicPublish = 0;
  private skippedFrames = 0;
  private publishedFrames = 0;

  constructor(
    private bus: DataBus,
    private config: Config
  ) {}

  /**
   * Start capturing screens at configured FPS
   */
  async start(): Promise<void> {
    if (this.isRunning) {
      console.warn('⚠️  Screen capture already running');
      return;
    }

    this.isRunning = true;
    const interval = 1000 / this.config.CAPTURE_FPS;

    console.log(`📺 Screen capture started at ${this.config.CAPTURE_FPS} FPS`);

    // Capture immediately
    await this.captureAndPublish();

    // Then capture at interval
    this.intervalId = setInterval(async () => {
      await this.captureAndPublish();
    }, interval);
  }

  /**
   * Stop capturing screens
   */
  async stop(): Promise<void> {
    if (!this.isRunning) {
      return;
    }

    this.isRunning = false;

    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }

    console.log('🛑 Screen capture stopped');
  }

  /**
   * Capture screen and publish frame event (only if changed)
   */
  private async captureAndPublish(): Promise<void> {
    try {
      // Capture screen (returns PNG buffer)
      const pngBuffer = await screenshot();
      const now = Date.now();

      // Check if we should publish this frame
      let shouldPublish = false;
      let changePercentage = 0;
      let publishReason = '';

      if (!this.lastFrame) {
        // First frame, always publish
        shouldPublish = true;
        publishReason = 'first frame';
        if (this.config.FRAME_CHANGE_DEBUG) {
          console.log('📸 First frame, publishing...');
        }
      } else {
        // Compare with last frame
        changePercentage = await compareFrames(this.lastFrame, pngBuffer);

        // Check if change exceeds threshold
        if (changePercentage >= this.config.FRAME_CHANGE_THRESHOLD) {
          // Check cooldown
          const timeSinceLastPublish = now - this.lastPublishTime;
          if (timeSinceLastPublish >= this.config.FRAME_CHANGE_COOLDOWN_MS) {
            shouldPublish = true;
            publishReason = 'change detected';
            if (this.config.FRAME_CHANGE_DEBUG) {
              console.log(`📸 Frame changed ${changePercentage.toFixed(2)}% (threshold: ${this.config.FRAME_CHANGE_THRESHOLD}%), publishing...`);
            }
          } else {
            this.skippedFrames++;
            if (this.config.FRAME_CHANGE_DEBUG) {
              console.log(`⏳ Frame changed ${changePercentage.toFixed(2)}% but cooldown active (${this.config.FRAME_CHANGE_COOLDOWN_MS - timeSinceLastPublish}ms remaining)`);
            }
          }
        } else {
          this.skippedFrames++;
          if (this.config.FRAME_CHANGE_DEBUG && this.skippedFrames % 10 === 0) {
            console.log(`🔄 Skipped ${this.skippedFrames} frames (last change: ${changePercentage.toFixed(2)}%)`);
          }
        }

        // Check if periodic publish is needed (even if no change detected)
        const timeSincePeriodicPublish = now - this.lastPeriodicPublish;
        if (!shouldPublish && timeSincePeriodicPublish >= this.config.SCREEN_PERIODIC_PUBLISH_INTERVAL_MS) {
          shouldPublish = true;
          publishReason = 'periodic snapshot';
          if (this.config.FRAME_CHANGE_DEBUG) {
            console.log(`⏰ Periodic snapshot (${(timeSincePeriodicPublish / 1000).toFixed(1)}s since last), publishing...`);
          }
        }
      }

      // Publish if needed
      if (shouldPublish) {
        // Convert to JPEG and encode as base64 data URL
        const dataUrl = await imageToBase64DataUrl(
          pngBuffer,
          this.config.IMAGE_WIDTH,
          this.config.IMAGE_QUALITY
        );

        // Get dimensions (from resized image)
        const width = this.config.IMAGE_WIDTH;
        const height = Math.floor(width / 1.78); // Approximate 16:9 aspect ratio

        // Publish frame event with reason
        const reason: 'change' | 'periodic' | 'first' =
          publishReason === 'periodic snapshot' ? 'periodic' :
          publishReason === 'first frame' ? 'first' : 'change';

        const event = createFrameEvent({
          image: dataUrl,
          width,
          height,
          sequence: this.frameSequence++,
          reason,
        });

        this.bus.publish(event);

        // Update tracking
        this.lastFrame = pngBuffer;
        this.lastPublishTime = now;
        this.publishedFrames++;
        this.skippedFrames = 0; // Reset skip counter

        // Update periodic publish timestamp if this was a periodic snapshot
        if (publishReason === 'periodic snapshot') {
          this.lastPeriodicPublish = now;
        }

        if (this.config.FRAME_CHANGE_DEBUG) {
          console.log(`✅ Published frame #${this.frameSequence - 1} (${publishReason}, total published: ${this.publishedFrames})`);
        }
      } else {
        // Still update lastFrame for comparison even if not publishing
        this.lastFrame = pngBuffer;
      }
    } catch (error) {
      console.error('❌ Screen capture error:', error);
    }
  }
}
