import type { Screen } from './game';

export type Overlay = 'picker' | 'deck' | 'codex' | 'boss' | null;

/** One dispatch boundary for clicks, keyboard activation and screen transitions. */
export function actionAllowed(screen: Screen | 'title', overlay: Overlay, action: string, busy: boolean): boolean {
  if (busy) return false;
  if (overlay === 'picker') return action === 'pick' || action === 'cancelpick';
  if (overlay === 'deck' || overlay === 'codex') return action === 'closemodal';
  if (overlay === 'boss') return action === 'facboss';
  const allowed: Record<Screen | 'title', readonly string[]> = {
    title: ['continue', 'newrun', 'daily', 'seedrun', 'codex', 'sound'],
    starter: ['starter', 'deck', 'share', 'quit', 'codex', 'sound'],
    play: ['sel', 'desel', 'fight', 'brawl', 'ally', 'recruit', 'support', 'invoke', 'discard', 'equip', 'drink', 'answer', 'endure', 'flee', 'leave', 'deck', 'share', 'quit', 'codex', 'sound', 'hint', 'hintsoff'],
    cleared: ['shop'],
    shop: ['buyr', 'buyg', 'buyu', 'sell', 'reroll', 'leaveshop', 'deck', 'codex', 'hint', 'hintsoff'],
    dead: ['newrun', 'seedrun', 'share', 'copycard', 'codex'],
    victory: ['newrun', 'seedrun', 'share', 'copycard', 'codex'],
  };
  return allowed[screen].includes(action);
}

/** Native controls keep their own Enter/Space behavior; shortcuts apply to the page. */
export function ownsKeyboardInput(tagName: string, contentEditable = false): boolean {
  return contentEditable || ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A', 'SUMMARY'].includes(tagName.toUpperCase());
}
