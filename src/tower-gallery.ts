// Dev page for Overdeck art: /tower-gallery.html?size=180. Not in the production build.
import './art.css';
import './tower.css';
import { artDefs } from './art';
import { ORDER_KEYS, ORDERS } from './tower-data';
import { CAPTAIN_NAMES, ORDER_RANKS, TOWER_BOSS_PHASED, TOWER_ICON, campArt, captainArt, honourArt, honourKeys, orderWindowArt, orderArt, orderEmblem, towerBackArt, towerBossArt, towerBossKeys } from './tower-art';

document.body.insertAdjacentHTML('afterbegin', artDefs());
const q = new URLSearchParams(location.search);
const size = Number(q.get('size')) || 160;
const only = q.get('only');
const fig = (art: string, cap: string, cls = '', w = size, h = size) =>
  `<figure class="${cls}"><div style="width:${w}px;height:${h}px">${art.replace('<svg', '<svg style="width:100%;height:100%"')}</div><figcaption>${cap}</figcaption></figure>`;
let h = '';
if (!only || only === 'orders') for (const o of ORDER_KEYS) {
  h += `<h2>${ORDERS[o].name}</h2><div class="row">` + [3, 6, 9].map((v, i) => fig(orderArt(o, v), ORDER_RANKS[o][i], `t-o-${o}`)).join('') +
    fig(orderArt(o, 9), 'small', `t-o-${o}`, 64, 64) + fig(orderEmblem(o), 'crest', `t-o-${o}`, 48, 48) + fig(orderEmblem(o), '', `t-o-${o}`, 20, 20) + '</div>';
}
if (!only || only === 'bosses') h += '<h2>Bosses</h2><div class="row">' + [...towerBossKeys(), 'nobody'].flatMap(k => [fig(towerBossArt(k), k, 't-boss-fig'), ...(TOWER_BOSS_PHASED.includes(k) ? [fig(towerBossArt(k, 2), k + ' phase 2', 't-boss-fig')] : [])]).join('') + '</div>';
if (!only || only === 'misc') h += '<h2>Back and icons</h2><div class="row">' + fig(towerBackArt(), 'back', '', size * 0.72, size) +
  Object.entries(TOWER_ICON).map(([k, a]) => fig(a, k, '', 40, 40)).join('') + '</div>';
if (!only || only === 'caps') h += '<h2>Captains, honours, scenes</h2><div class="row">' + ORDER_KEYS.map(o => fig(captainArt(o), CAPTAIN_NAMES[o], `t-o-${o}`)).join('') + '</div><div class="row" style="margin-top:10px">' +
  [...honourKeys(), 'nothing'].map(k => fig(honourArt(k), k, '', 56, 56) + fig(honourArt(k), '', '', 24, 24)).join('') + '</div><div class="row" style="margin-top:10px">' +
  fig(campArt(), 'camp', '', size * 2, size) + ORDER_KEYS.map(o => fig(orderWindowArt(o), 'window', '', size * 0.6, size)).join('') + '</div>';
document.getElementById('app')!.innerHTML = h;
