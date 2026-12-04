/**
 * The film's captions and title cards, drawn as a web page with the game's own fonts and logo, then
 * captured on a transparent background by the recording script and laid over the video by ffmpeg.
 */
import '@fontsource/manrope/latin-500.css'
import '@fontsource/manrope/latin-700.css'
import '@fontsource/manrope/greek-500.css'
import '@fontsource/manrope/greek-700.css'
import '@fontsource/noto-serif/greek-600.css'
import '@fontsource/noto-serif/latin-600.css'
import '@fontsource/tiny5/latin-400.css'
import { logoColors, logoPolygons, logoViewBox } from '../../src/ui/logoShape'

export type Card =
  | { kind: 'caption'; el: string; en: string; raised?: boolean }
  | { kind: 'title'; el: string; en: string }
  | { kind: 'closing'; el: string; en: string; link: string }

const logo = (size: string) => `<svg viewBox="${logoViewBox}" style="width:${size};height:${size}">${logoPolygons
  .map(({ face, points }) => `<polygon points="${points}" fill="${logoColors[face]}" stroke="${logoColors[face]}" stroke-width="0.25" stroke-linejoin="round"/>`)
  .join('')}</svg>`

const escape = (text: string) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

const style = document.createElement('style')
// Sizes in vw, so a card drawn at any video size keeps the same proportions.
style.textContent = `
  html, body { margin: 0; background: transparent; width: 100vw; height: 100vh; overflow: hidden; }
  #card { position: absolute; inset: 0; font-family: Manrope, sans-serif; color: #fbf3df; }
  .caption { position: absolute; left: 3.4vw; bottom: 4.2vw; padding: 1.05vw 1.6vw 1.1vw; border-radius: 0.7vw;
    background: linear-gradient(180deg, #1d2a22e6, #16201ae6); border-left: 0.32vw solid #d8a64a; box-shadow: 0 0.6vw 2vw #0006; }
  /* Over the game's interface: above its key hints in the bottom-left corner. */
  .caption.raised { bottom: calc(118px + 1.2vw); }
  .caption .el { font-family: 'Noto Serif', serif; font-weight: 600; font-size: 2.05vw; line-height: 1.2; }
  .caption .en { margin-top: 0.25vw; font-size: 1.22vw; font-weight: 500; color: #e3d6b4; letter-spacing: 0.01em; }
  .title, .closing { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center;
    text-align: center; background: radial-gradient(ellipse at center, #0f1712a8 0%, #0f171270 45%, transparent 75%); }
  .name { font-family: Tiny5, monospace; font-size: 7.4vw; line-height: 1; margin-top: 1vw; letter-spacing: 0.02em;
    text-shadow: 0.35vw 0.35vw 0 #3b2a1a; }
  .title .el, .closing .el { margin-top: 1.4vw; font-family: 'Noto Serif', serif; font-weight: 600; font-size: 2.6vw; text-shadow: 0 0.2vw 1vw #000a; }
  .title .en, .closing .en { margin-top: 0.4vw; font-size: 1.5vw; font-weight: 500; color: #eadfc2; text-shadow: 0 0.2vw 1vw #000a; }
  .link { margin-top: 1.6vw; padding: 0.6vw 1.6vw; border-radius: 0.6vw; background: #d8a64a; color: #1d1a14; font-weight: 700; font-size: 1.6vw; }
`
document.head.append(style)

function render(card: Card) {
  const root = document.getElementById('card')!
  if (card.kind === 'caption') {
    root.innerHTML = `<div class="caption${card.raised ? ' raised' : ''}"><div class="el">${escape(card.el)}</div><div class="en">${escape(card.en)}</div></div>`
  } else {
    root.innerHTML = `<div class="${card.kind}">${logo('9vw')}<div class="name">KivoPolis</div>
      <div class="el">${escape(card.el)}</div><div class="en">${escape(card.en)}</div>
      ${card.kind === 'closing' ? `<div class="link">${escape(card.link)}</div>` : ''}</div>`
  }
  return document.fonts.ready.then(() => true)
}

Object.assign(window, { __filmCard: render })
