/* Rewarded ads (CrazyGames or GameDistribution), always the player's choice, never forced:
   - a supply-crate button among the quick buttons during play pays supply tokens; at dawn it glows and pays double,
     once a morning, even during the cooldown;
   - the defeat card offers a second chance: back to dawn with tokens and two veterans (end.js);
   - the victory card adds tokens carried to the next front (end.js);
   - the shop pays crystals a few times a day (meta.js / ui/meta.js).
   On sites without a portal, or when no ad is ready, none of these buttons show. */
import {PURSE} from '../config.js';
import {tokN, tr} from '../i18n/index.js';
import {S} from '../state.js';
import {toast} from '../logic/rules.js';
import {PF} from '../platform.js';
import {$} from './dom.js';
import {inGame} from './menu.js';

export const REWARD = 10, // the crate during the day
  DAWN_REWARD = 20, // the crate in the first minute of a morning
  DAWN_WINDOW = 50; // seconds of game time after dawn while the double crate is offered
const COOLDOWN = 120e3, // between two rewarded ads that played
  RETRY = 30e3; // after an ad that could not play
let readyAt = 0,
  busy = false;

// why an ad did not play, in the player's language
export function adFailText() {
  return tr(PF.lastError === 'adblock' ? 'ad_block' : PF.lastError === 'cooldown' ? 'ad_wait' : 'ad_none');
}

// every rewarded ad goes through here, so they all share one cooldown and one "busy" flag
export async function watchAd() {
  if (busy) return false;
  busy = true;
  const ok = await PF.rewarded();
  busy = false;
  readyAt = performance.now() + (ok ? COOLDOWN : RETRY);
  return ok;
}
export const adReady = () => PF.canReward && !busy;
// cards and panels that offer an ad redraw when one becomes ready or stops being ready (GameDistribution preloads them)
const readyFns = [];
let wasReady = null;
export function onAdReady(fn) {
  readyFns.push(fn);
}

// the morning offer: from day 2, the first minute of daylight, once a day
function dawnOffer() {
  return !S.night && S.day >= 2 && S.phaseT < DAWN_WINDOW && S.dawnAd !== S.day;
}

// called every frame: the crate shows only while playing, with an ad ready, room in the purse and the cooldown over (or at dawn)
let shown = '';
export function syncAdButton() {
  const r = adReady();
  if (r !== wasReady) {
    wasReady = r;
    for (const fn of readyFns) fn();
  }
  const b = $('qAd'),
    dawn = inGame() && dawnOffer(),
    show =
      adReady() &&
      inGame() &&
      !S.paused &&
      $('menu').hidden &&
      S.coins < PURSE &&
      (dawn || performance.now() >= readyAt),
    key = show ? (dawn ? 'd' : 'n') + tr('ad_btn', 0) : '';
  if (key === shown) return;
  shown = key;
  b.hidden = !show;
  if (!show) return;
  const n = dawn ? DAWN_REWARD : REWARD;
  b.classList.toggle('hot', dawn);
  $('qAdS').textContent = '+' + n;
  b.title = tr(dawn ? 'ad_dawnBtn' : 'ad_btn', tokN(n));
  b.setAttribute('aria-label', b.title);
}

export function initAdButton() {
  $('qAd').addEventListener('click', async e => {
    e.currentTarget.blur();
    if (busy || !inGame()) return;
    const dawn = dawnOffer(),
      n = dawn ? DAWN_REWARD : REWARD;
    $('qAd').hidden = true;
    shown = '';
    S.paused = true;
    const ok = await watchAd();
    if ($('menu').hidden) S.paused = false;
    if (ok) {
      if (dawn) S.dawnAd = S.day;
      S.coins = Math.min(PURSE, S.coins + n);
      toast(tr(dawn ? 'ad_dawnGot' : 'ad_got', tokN(n)));
    } else toast(adFailText(), true);
  });
}
