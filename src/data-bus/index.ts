/**
 * Data Bus - Event-driven communication for Agen-Teach V2
 *
 * Provides decoupled pub/sub messaging between components with FPS rate limiting.
 */

import { EventEmitter } from 'events';
import type { BusEvent, EventType } from '../types.ts';

/**
 * Event handler function type
 */
export type EventHandler = (event: BusEvent) => void;

/**
 * DataBus class - central event bus for all system events
 */
export class DataBus extends EventEmitter {
  private eventCounts: Map<EventType, number> = new Map();
  private eventHistory: BusEvent[] = [];
  private maxHistorySize = 1000;

  constructor() {
    super();
    // Increase max listeners to support multiple subscribers
    this.setMaxListeners(100);
  }

  /**
   * Publish an event to all subscribers
   */
  publish(event: BusEvent): void {
    // Track event counts
    const count = this.eventCounts.get(event.type) || 0;
    this.eventCounts.set(event.type, count + 1);

    // Store in event history
    this.eventHistory.push(event);
    if (this.eventHistory.length > this.maxHistorySize) {
      this.eventHistory.shift();
    }

    // Emit to specific event type listeners
    this.emit(event.type, event);

    // Emit to wildcard listeners (listen to all events)
    this.emit('*', event);
  }

  /**
   * Subscribe to events with optional FPS rate limiting
   *
   * @param eventType - Event type to subscribe to (or '*' for all)
   * @param handler - Event handler function
   * @param fps - Optional FPS limit for rate limiting
   */
  subscribe(eventType: EventType | '*', handler: EventHandler, fps?: number): void {
    if (fps) {
      // Rate-limited subscription
      const interval = 1000 / fps; // milliseconds between events
      let lastEmit = 0;

      const rateLimitedHandler = (event: BusEvent) => {
        const now = Date.now();
        if (now - lastEmit >= interval) {
          handler(event);
          lastEmit = now;
        }
      };

      this.on(eventType, rateLimitedHandler);
    } else {
      // No rate limiting - receive all events
      this.on(eventType, handler);
    }
  }

  /**
   * Unsubscribe from events
   */
  unsubscribe(eventType: EventType | '*', handler: EventHandler): void {
    this.off(eventType, handler);
  }

  /**
   * Get event statistics
   */
  getStats(): Map<EventType, number> {
    return new Map(this.eventCounts);
  }

  /**
   * Reset event statistics
   */
  resetStats(): void {
    this.eventCounts.clear();
  }

  /**
   * Get event history with optional filtering
   *
   * @param type - Optional event type filter
   * @param startTime - Optional start timestamp (ms)
   * @param endTime - Optional end timestamp (ms)
   * @returns Filtered array of events
   */
  getEventHistory(
    type?: EventType,
    startTime?: number,
    endTime?: number
  ): BusEvent[] {
    let events = this.eventHistory;

    // Filter by type
    if (type) {
      events = events.filter(e => e.type === type);
    }

    // Filter by time range
    if (startTime !== undefined || endTime !== undefined) {
      events = events.filter(e => {
        if (startTime !== undefined && e.timestamp < startTime) return false;
        if (endTime !== undefined && e.timestamp > endTime) return false;
        return true;
      });
    }

    return events;
  }
}
