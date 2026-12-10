import { describe, expect, it } from 'vitest';
import { actionAllowed, ownsKeyboardInput } from '../src/ui-policy';

describe('input boundary regressions', () => {
  it('blocks background shop actions while a card picker is open', () => {
    for (const action of ['leaveshop', 'reroll', 'buyg', 'buyr', 'deck']) expect(actionAllowed('shop', 'picker', action, false)).toBe(false);
    expect(actionAllowed('shop', 'picker', 'pick', false)).toBe(true);
    expect(actionAllowed('shop', 'picker', 'cancelpick', false)).toBe(true);
  });
  it('blocks room actions behind deck and boss dialogs', () => {
    for (const modal of ['deck', 'boss'] as const) for (const action of ['fight', 'flee', 'sel', 'leave', 'quit']) expect(actionAllowed('play', modal, action, false)).toBe(false);
    expect(actionAllowed('play', 'deck', 'closemodal', false)).toBe(true);
    expect(actionAllowed('play', 'boss', 'facboss', false)).toBe(true);
  });
  it('rejects stale controls after transitions and repeated starter choices', () => {
    expect(actionAllowed('play', null, 'starter', false)).toBe(false);
    expect(actionAllowed('play', null, 'leaveshop', false)).toBe(false);
    expect(actionAllowed('cleared', null, 'fight', false)).toBe(false);
    expect(actionAllowed('starter', null, 'starter', false)).toBe(true);
  });
  it('blocks all actions during an unresolved animation', () => {
    for (const action of ['fight', 'flee', 'leave', 'quit', 'desel']) expect(actionAllowed('play', null, action, true)).toBe(false);
  });
  it('leaves native button and disclosure activation to the browser', () => {
    for (const tag of ['BUTTON', 'A', 'INPUT', 'SELECT', 'TEXTAREA', 'SUMMARY']) expect(ownsKeyboardInput(tag)).toBe(true);
    expect(ownsKeyboardInput('DIV', true)).toBe(true);
    expect(ownsKeyboardInput('BODY')).toBe(false);
  });
});

import { towerActionAllowed } from '../src/ui-policy';
describe('tower input boundary', () => {
  it('blocks the hand and the bar behind tower dialogs', () => {
    for (const action of ['tsel', 'tplay', 'tpay', 'trest', 'tquit', 'tpile']) {
      expect(towerActionAllowed('climb', 'act', 'pile', action, false)).toBe(false);
      expect(towerActionAllowed('climb', 'act', 'rest', action, false)).toBe(false);
      expect(towerActionAllowed('climb', 'mend', 'mend', action, false)).toBe(false);
    }
    expect(towerActionAllowed('climb', 'act', 'pile', 'tclose', false)).toBe(true);
    expect(towerActionAllowed('climb', 'act', 'rest', 'trestpick', false)).toBe(true);
    expect(towerActionAllowed('climb', 'mend', 'mend', 'tmendok', false)).toBe(true);
  });
  it('lets each phase do only its own thing', () => {
    expect(towerActionAllowed('climb', 'act', null, 'tplay', false)).toBe(true);
    expect(towerActionAllowed('climb', 'act', null, 'trest', false)).toBe(true);
    expect(towerActionAllowed('climb', 'act', null, 'tpay', false)).toBe(false);
    expect(towerActionAllowed('climb', 'act', null, 'tpass', false)).toBe(false);
    expect(towerActionAllowed('climb', 'extra', null, 'tpass', false)).toBe(true);
    expect(towerActionAllowed('climb', 'extra', null, 'trest', false)).toBe(false);
    expect(towerActionAllowed('climb', 'pay', null, 'tpay', false)).toBe(true);
    expect(towerActionAllowed('climb', 'pay', null, 'tplay', false)).toBe(false);
    expect(towerActionAllowed('climb', 'act', null, 'tplay', true)).toBe(false);
  });
  it('ends a climb with only the end-sheet actions', () => {
    for (const screen of ['lost', 'summit'] as const) {
      expect(towerActionAllowed(screen, 'act', null, 'tplay', false)).toBe(false);
      expect(towerActionAllowed(screen, 'act', null, 'tower', false)).toBe(true);
      expect(towerActionAllowed(screen, 'act', null, 'tquit', false)).toBe(true);
    }
  });
  it('guards the banner screen and the camp', () => {
    expect(towerActionAllowed('banner', 'act', null, 'tlead', false)).toBe(true);
    expect(towerActionAllowed('banner', 'act', null, 'tplay', false)).toBe(false);
    expect(towerActionAllowed('camp', 'act', null, 'thonour', false)).toBe(true);
    expect(towerActionAllowed('camp', 'act', null, 'tplay', false)).toBe(false);
    expect(towerActionAllowed('camp', 'act', 'tend', 'tleave', false)).toBe(false);
    expect(towerActionAllowed('camp', 'act', 'tend', 'ttendok', false)).toBe(true);
    expect(towerActionAllowed('camp', 'act', 'drill', 'tdrillpick', false)).toBe(true);
    expect(towerActionAllowed('camp', 'act', 'drill', 'trecruit', false)).toBe(false);
    expect(towerActionAllowed('camp', 'act', 'pile', 'tclose', false)).toBe(true);
  });
});
