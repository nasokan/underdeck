import type { Screen } from './game';
import type { Phase, TowerScreen } from './tower';

export type Overlay = 'picker' | 'deck' | 'codex' | 'boss' | 'tower' | null;
/** Tower dialogs: choosing cards to mend, to rest with, to tend or to drill, or looking through a pile. */
export type TowerOverlay = 'mend' | 'rest' | 'pile' | 'tend' | 'drill' | null;

/** One dispatch boundary for clicks, keyboard activation and screen transitions. */
export function actionAllowed(screen: Screen | 'title', overlay: Overlay, action: string, busy: boolean): boolean {
  if (busy) return false;
  if (overlay === 'picker') return action === 'pick' || action === 'cancelpick';
  if (overlay === 'deck' || overlay === 'codex') return action === 'closemodal';
  if (overlay === 'boss') return action === 'facboss';
  const allowed: Record<Screen | 'title', readonly string[]> = {
    title: ['continue', 'newrun', 'daily', 'seedrun', 'codex', 'sound', 'tower', 'towercontinue'],
    starter: ['starter', 'deck', 'share', 'quit', 'codex', 'sound'],
    play: ['sel', 'desel', 'fight', 'brawl', 'ally', 'recruit', 'support', 'invoke', 'discard', 'equip', 'drink', 'flee', 'leave', 'deck', 'share', 'quit', 'codex', 'sound', 'hint', 'hintsoff'],
    cleared: ['shop'],
    shop: ['buyr', 'buyg', 'sell', 'reroll', 'leaveshop', 'deck', 'codex', 'hint', 'hintsoff'],
    dead: ['newrun', 'seedrun', 'share', 'copycard', 'codex'],
    victory: ['newrun', 'seedrun', 'share', 'copycard', 'codex'],
  };
  return allowed[screen].includes(action);
}

/** The same boundary for the tower mode. Phases decide what the hand does; dialogs block everything behind them. */
export function towerActionAllowed(screen: TowerScreen, phase: Phase, overlay: TowerOverlay, action: string, busy: boolean): boolean {
  if (busy) return false;
  if (screen === 'banner') return ['tlead', 'tquit', 'sound'].includes(action) && !overlay;
  if (screen === 'camp') {
    if (overlay === 'pile') return action === 'tclose';
    if (overlay === 'tend') return ['ttendpick', 'ttendok', 'tclose'].includes(action);
    if (overlay === 'drill') return action === 'tdrillpick' || action === 'tclose';
    return !overlay && ['thonour', 'tcaptain', 'ttend', 'tdrill', 'trecruit', 'tleave', 'tpile', 'tquit', 'sound'].includes(action);
  }
  if (screen !== 'climb') return ['tower', 'towerseed', 'tquit'].includes(action) && !overlay;
  if (overlay === 'pile') return action === 'tclose';
  if (overlay === 'rest') return action === 'trestpick' || action === 'tclose';
  if (overlay === 'mend' || phase === 'mend') return ['tmendpick', 'tmendundo', 'tmendok'].includes(action);
  const always = ['tsel', 'tclear', 'tpile', 'tquit', 'sound'];
  const byPhase: Record<Exclude<Phase, 'mend'>, readonly string[]> = {
    act: ['tplay', 'trest'],
    extra: ['tplay', 'tpass'],
    pay: ['tpay', 'tsuggest'],
  };
  return always.includes(action) || byPhase[phase].includes(action);
}

/** Native controls keep their own Enter/Space behavior; shortcuts apply to the page. */
export function ownsKeyboardInput(tagName: string, contentEditable = false): boolean {
  return contentEditable || ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A', 'SUMMARY'].includes(tagName.toUpperCase());
}
