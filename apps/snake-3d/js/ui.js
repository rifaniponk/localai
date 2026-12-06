// Serpent Grove 3D — botanical glassmorphic HUD, overlays, popups, mobile controls.
import * as THREE from 'three';
import { DIRS } from './logic.js';

const $ = (id) => document.getElementById(id);

export class UI {
  constructor({ onDirection, onStart, onResume, onRestart, onPause, onCamera, onMute, onMenu }) {
    this.hud = $('hud');
    this.scoreEl = $('hud-score');
    this.bestEl = $('hud-best');
    this.lenEl = $('hud-len');
    this.comboChip = $('hud-combo-chip');
    this.comboEl = $('hud-combo');
    this.titleOverlay = $('overlay-title');
    this.pauseOverlay = $('overlay-pause');
    this.overOverlay = $('overlay-over');
    this.overTitle = $('over-title');
    this.overScore = $('over-score');
    this.overBest = $('over-best');
    this.overNew = $('over-new');
    this.overLen = $('over-len');
    this.overFruits = $('over-fruits');
    this.camMenuLabel = $('cam-menu-label');
    this.muteBtn = $('btn-mute');
    this.icoSoundOn = $('ico-sound-on');
    this.icoSoundOff = $('ico-sound-off');
    this.camBtn = $('btn-cam');
    this.camTag = $('cam-tag');
    this.dpad = $('dpad');
    this.popups = $('popups');
    this._cache = {};
    this._proj = new THREE.Vector3();

    $('btn-play').addEventListener('click', onStart);
    $('btn-resume').addEventListener('click', onResume);
    $('btn-restart-p').addEventListener('click', onRestart);
    $('btn-again').addEventListener('click', onRestart);
    $('btn-pause').addEventListener('click', onPause);
    this.camBtn.addEventListener('click', onCamera);
    this.muteBtn.addEventListener('click', onMute);
    $('btn-cam-menu').addEventListener('click', onCamera);
    $('btn-menu-p').addEventListener('click', onMenu);
    $('btn-menu-o').addEventListener('click', onMenu);

    for (const [id, dir] of [['dpad-up', DIRS.UP], ['dpad-down', DIRS.DOWN], ['dpad-left', DIRS.LEFT], ['dpad-right', DIRS.RIGHT]]) {
      $(id).addEventListener('pointerdown', (e) => {
        e.preventDefault();
        onDirection(dir);
      });
    }

    // Full-screen swipe steering (touch-action: none on canvas).
    let sx = 0, sy = 0, tracking = false;
    const cv = $('game');
    cv.addEventListener('touchstart', (e) => {
      const t = e.changedTouches[0];
      sx = t.clientX; sy = t.clientY; tracking = true;
    }, { passive: true });
    cv.addEventListener('touchend', (e) => {
      if (!tracking) return;
      tracking = false;
      const t = e.changedTouches[0];
      const dx = t.clientX - sx, dy = t.clientY - sy;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
      if (Math.abs(dx) > Math.abs(dy)) onDirection(dx > 0 ? DIRS.RIGHT : DIRS.LEFT);
      else onDirection(dy > 0 ? DIRS.DOWN : DIRS.UP);
    }, { passive: true });

    this._syncMobile();
    window.addEventListener('resize', () => this._syncMobile());
  }

  _syncMobile() {
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    const narrow = window.innerWidth < 760;
    this.dpad.classList.toggle('hidden', !(coarse || narrow));
  }

  setMuted(muted) {
    this.icoSoundOn.classList.toggle('hidden', muted);
    this.icoSoundOff.classList.toggle('hidden', !muted);
    this.muteBtn.classList.toggle('off', muted);
    this.muteBtn.setAttribute('aria-pressed', String(muted));
  }

  setCamLabel(preset) {
    this.camTag.classList.toggle('hidden', preset !== 'follow');
    this.camMenuLabel.textContent = preset === 'follow' ? 'Camera: Follow' : 'Camera: Orbit';
  }

  update(state, logic) {
    const c = this._cache;
    if (c.score !== state.score) { this.scoreEl.textContent = state.score; c.score = state.score; }
    if (c.best !== state.best) { this.bestEl.textContent = state.best; c.best = state.best; }
    if (c.length !== state.length) { this.lenEl.textContent = state.length; c.length = state.length; }
    const showCombo = state.phase === 'PLAY' && logic.combo > 1 && logic.comboTimer > 0;
    if (c.combo !== showCombo) { this.comboChip.classList.toggle('hidden', !showCombo); c.combo = showCombo; }
    if (showCombo && c.comboVal !== logic.combo) {
      this.comboEl.textContent = `×${logic.combo}`;
      c.comboVal = logic.combo;
    }

    const phase = state.phase;
    if (c.phase !== phase) {
      this.titleOverlay.classList.toggle('hidden', phase !== 'TITLE');
      this.pauseOverlay.classList.toggle('hidden', phase !== 'PAUSE');
      this.overOverlay.classList.toggle('hidden', phase !== 'GAMEOVER' && phase !== 'WIN');
      this.hud.classList.toggle('dim', phase === 'TITLE');
      c.phase = phase;
      if (phase === 'GAMEOVER' || phase === 'WIN') this._fillOver(state);
    }
  }

  _fillOver(state) {
    const won = state.phase === 'WIN';
    this.overTitle.textContent = won ? 'Garden Mastered!' : 'Game Over';
    this.overScore.textContent = state.score;
    this.overBest.textContent = state.best;
    this.overNew.classList.toggle('hidden', !state.newBest);
    this.overLen.textContent = state.length;
    this.overFruits.textContent = state.eaten;
  }

  popup(text, worldPos, camera, color = '#f4d486') {
    this._proj.copy(worldPos);
    this._proj.y += 0.9;
    this._proj.project(camera);
    const x = (this._proj.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-this._proj.y * 0.5 + 0.5) * window.innerHeight;
    const el = document.createElement('div');
    el.className = 'score-popup';
    el.style.left = `${Math.round(x)}px`;
    el.style.top = `${Math.round(y)}px`;
    el.style.color = color;
    el.textContent = text;
    this.popups.appendChild(el);
    setTimeout(() => el.remove(), 950);
  }
}