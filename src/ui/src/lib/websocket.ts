/**
 * WebSocket client for receiving events from Agen-Teach backend
 */

export interface BusEvent {
  id: string;
  timestamp: number;
  source: 'capture' | 'voice' | 'listener' | 'bundler' | 'executor';
  type: string;
  payload: any;
}

export interface TranscriptMessage {
  text: string;
  speaker: 'user' | 'agent' | 'listener' | 'executor';
  timestamp: number;
}

export class WebSocketClient {
  private ws: WebSocket | null = null;
  private reconnectTimeout: NodeJS.Timeout | null = null;
  private eventListeners: Map<string, Set<(event: BusEvent) => void>> = new Map();
  private rawMessageHandler: ((data: any) => void) | null = null;
  private reconnectDelay = 1000;

  constructor(private url: string) {}

  connect(): void {
    try {
      this.ws = new WebSocket(this.url);

      this.ws.onopen = () => {
        console.log('✅ Connected to Agen-Teach backend');
        this.reconnectDelay = 1000; // Reset delay on successful connection
      };

      this.ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          console.log('📨 [WebSocket] Message received:', data.type);

          if (data.type === 'history') {
            // Process historical events
            data.events?.forEach((evt: BusEvent) => this.handleEvent(evt));
          } else if (data.type === 'event') {
            // Process real-time event
            this.handleEvent(data.data);
          } else if (data.type === 'skill_generated') {
            console.log('🎯 [WebSocket] Skill generated message detected');
            console.log('   Handler exists:', !!this.rawMessageHandler);
            console.log('   Success:', data.success);
            console.log('   Content length:', data.content?.length || 0);
            // Handle skill generation response
            if (this.rawMessageHandler) {
              console.log('   Calling rawMessageHandler...');
              this.rawMessageHandler(data);
            } else {
              console.error('   ERROR: rawMessageHandler is null!');
            }
          } else {
            console.log('📬 [WebSocket] Other message type, checking handler...');
            // Handle other raw messages
            if (this.rawMessageHandler) {
              this.rawMessageHandler(data);
            }
          }
        } catch (error) {
          console.error('Failed to parse message:', error);
        }
      };

      this.ws.onclose = () => {
        console.log('❌ Disconnected from backend');
        this.scheduleReconnect();
      };

      this.ws.onerror = (error) => {
        console.error('WebSocket error:', error);
      };
    } catch (error) {
      console.error('Failed to connect:', error);
      this.scheduleReconnect();
    }
  }

  private handleEvent(event: BusEvent): void {
    // Notify all listeners for this event type
    const listeners = this.eventListeners.get(event.type);
    if (listeners) {
      listeners.forEach((callback) => callback(event));
    }

    // Notify wildcard listeners
    const wildcardListeners = this.eventListeners.get('*');
    if (wildcardListeners) {
      wildcardListeners.forEach((callback) => callback(event));
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimeout) return;

    this.reconnectTimeout = setTimeout(() => {
      console.log('🔄 Attempting to reconnect...');
      this.reconnectTimeout = null;
      this.reconnectDelay = Math.min(this.reconnectDelay * 2, 10000);
      this.connect();
    }, this.reconnectDelay);
  }

  subscribe(eventType: string, callback: (event: BusEvent) => void): () => void {
    if (!this.eventListeners.has(eventType)) {
      this.eventListeners.set(eventType, new Set());
    }

    this.eventListeners.get(eventType)!.add(callback);

    // Return unsubscribe function
    return () => {
      const listeners = this.eventListeners.get(eventType);
      if (listeners) {
        listeners.delete(callback);
      }
    };
  }

  setRawMessageHandler(handler: (data: any) => void): void {
    this.rawMessageHandler = handler;
  }

  send(message: string): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(message);
    } else {
      console.error('WebSocket is not connected');
    }
  }

  disconnect(): void {
    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }

    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}