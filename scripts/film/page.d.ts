// What the recording script reaches inside the game page (development builds only).
declare global {
  interface Window {
    __polisFilm: any
    __polisView: any
    __filmClock: { hold(): void; step(ms: number, frames?: number): void; release(): void; held: boolean }
    __filmScene: () => any
    __filmBubble: (id: string, phrase: number) => void
    __filmCard: (card: unknown) => Promise<boolean>
    __shotFrame?: (t: number) => void
  }
}
export {}
