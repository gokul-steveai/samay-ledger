export type SyncMessage =
  | { type: 'ledger.changed'; origin: string }
  | { type: 'timer.changed'; origin: string }

const CHANNEL_NAME = 'chrono-atelier-sync-v1'

export class TabSyncAdapter {
  private channel: BroadcastChannel | null = null
  private readonly tabId =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : 'ssr'

  constructor() {
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      this.channel = new BroadcastChannel(CHANNEL_NAME)
    }
  }

  broadcast(type: SyncMessage['type']): void {
    this.channel?.postMessage({ type, origin: this.tabId } satisfies SyncMessage)
  }

  subscribe(handler: (msg: SyncMessage) => void): () => void {
    if (!this.channel) return () => {}
    const listener = (event: MessageEvent<SyncMessage>) => {
      if (event.data && event.data.origin !== this.tabId) {
        handler(event.data)
      }
    }
    this.channel.addEventListener('message', listener)
    return () => this.channel?.removeEventListener('message', listener)
  }

  close(): void {
    this.channel?.close()
  }
}
