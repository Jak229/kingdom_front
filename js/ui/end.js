/* Victory and defeat card. */
import {tr} from '../i18n/index.js';
import {roman} from '../util.js';
import {S} from '../state.js';
import {nextFrontState} from '../logic/step.js';
import {clearSave, readSave, saveGame} from '../save.js';
import {AU} from '../audio.js';
import {PF} from '../platform.js';
import {adFailText, adReady, onAdReady, watchAd} from './adbutton.js';
import {PURSE} from '../config.js';
import {syncCorner} from './menu.js';
import {achieve, dailyEnd, dailyRec, ev, streakNext, today} from '../meta.js';
import {dailyPlan} from '../logic/daily.js';

export function gameOver() {
  if (S.over) return;
  S.over = true;
  showEnd(false);
}
export function showEnd(won) {
  if (won) ev('victory');
  // a defeat keeps the dawn save: the commander can go back to that morning instead of starting over
  S.reviveSv = won ? null : readSave(!!S.daily, S.daily && S.daily.d);
  if (S.daily) {
    // the operation of the day has no next front: it ends here and goes into today's record
    if (won) clearSave(true);
    dailyEnd(S.daily.d, S.day - 1, S.kills, won);
    if (won) PF.happytime();
  } else if (won) {
    if (S.front + 1 >= 3) achieve('front3');
    S.nextFront = nextFrontState(S);
    saveGame(S.nextFront);
    PF.happytime();
  }
  S.endWon = won;
  fillEnd();
  AU.jingle(won);
  document.getElementById('menu').hidden = true;
  document.getElementById('end').hidden = false;
  syncCorner();
}
export function fillEnd() {
  const won = S.endWon,
    el = id => document.getElementById(id);
  el('nextFront').hidden = !won || !!S.daily;
  const rv = el('revive');
  rv.hidden = !S.reviveSv;
  if (S.reviveSv) rv.textContent = tr('e_revive', roman(S.reviveSv.day), S.reviveSv.day);
  // the paid-by-ad second chance sits next to the free one: the same dawn, with supplies and two veterans
  const ra = el('reviveAd');
  ra.hidden = !S.reviveSv || !adReady();
  if (!ra.hidden && !ra.disabled) ra.textContent = tr('e_reviveAd', REVIVE_TOK, REVIVE_VET);
  el('bonus').hidden = !won || !!S.daily || !adReady() || !!S.bonusGot;
  el('bonus').textContent = tr('e_bonus', BONUS);
  el('restart').classList.toggle('alt', (won && !S.daily) || !!S.reviveSv);
  el('endStamp').textContent = tr(won ? 'e_stampWin' : 'e_stampLose');
  const h = el('endTitle'),
    sp = document.createElement('span');
  h.textContent = tr(won ? 'e_winA' : 'e_loseA') + ' ';
  sp.textContent = tr(won ? 'e_winB' : 'e_loseB');
  h.appendChild(sp);
  let t = won
    ? tr(S.wonBy === 'portals' ? 'e_portals' : 'e_rocket', S.day, S.kills)
    : tr('e_lose', S.day, S.kills);
  if (won && !S.daily) {
    const c = S.nextFront.carried;
    t += tr(
      'e_carry',
      roman(S.front),
      roman(S.front + 1),
      c.g,
      c.b,
      S.dog ? tr('e_dog') : '',
      S.front,
      S.front + 1
    );
  }
  if (won && S.bonusGot) t += ' ' + tr('e_bonusGot', BONUS);
  if (S.daily) {
    const n = S.day - 1,
      r = dailyRec(S.daily.d);
    t += ' ' + tr('e_daily', n);
    if (n > (S.daily.prev || 0)) t += ' ' + tr('e_dailyRec');
    else if (r) t += ' ' + tr('e_dailyBest', r.best);
  }
  // a reason to come back tomorrow
  if (!won) t += ' ' + tr('e_tomorrow', streakNext(), tr('mod_' + dailyPlan(today(1)).m));
  el('restart').textContent = tr(S.daily ? 'd_again' : 'm_new');
  el('endText').textContent = t;
}
// rewarded ad on the victory card: extra coins carried to the next front
const BONUS = 15;
// rewarded second chance on the defeat card
export const REVIVE_TOK = 20,
  REVIVE_VET = 2;
let onRevive = () => {};
// menu.js hands in how to start the game from a save (it owns begin())
export function setReviveStart(fn) {
  onRevive = fn;
}
export function initEnd() {
  const b = document.getElementById('bonus');
  b.addEventListener('click', async () => {
    if (b.disabled || !S.nextFront) return;
    b.disabled = true;
    const ok = await watchAd();
    b.disabled = false;
    if (!ok) {
      // say why instead of silently doing nothing, then offer the button again
      b.textContent = adFailText();
      setTimeout(fillEnd, 3500);
      return;
    }
    if (S.bonusGot || !S.nextFront) return;
    S.bonusGot = true;
    S.nextFront.coins = Math.min(PURSE, S.nextFront.coins + BONUS);
    saveGame(S.nextFront);
    fillEnd();
  });
  onAdReady(() => {
    if (!document.getElementById('end').hidden) fillEnd();
  });
  const ra = document.getElementById('reviveAd');
  ra.addEventListener('click', async () => {
    const sv = S.reviveSv;
    if (ra.disabled || !sv) return;
    ra.disabled = true;
    const ok = await watchAd();
    ra.disabled = false;
    if (!ok) {
      ra.textContent = adFailText();
      setTimeout(fillEnd, 3500);
      return;
    }
    if (S.reviveSv !== sv) return;
    onRevive({...sv, coins: Math.min(PURSE, (sv.coins || 0) + REVIVE_TOK)}, REVIVE_VET);
  });
}
