import { clamp } from '../utils/math.js';

/**
 * 输入管理器：左侧动态虚拟摇杆（多点触控安全）+ PC 键盘 WASD / 方向键
 */
export class InputManager {
  constructor(zoneEl, baseEl, thumbEl) {
    this.zoneEl = zoneEl;
    this.baseEl = baseEl;
    this.thumbEl = thumbEl;

    this.keys = new Set();
    this.joyActive = false;
    this.joyTouchId = null;
    this.originX = 0;
    this.originY = 0;
    this.joyVecX = 0;
    this.joyVecY = 0;
    this.maxRadius = 46;
    this.mode = 'auto';

    this.isTouchDevice =
      typeof window !== 'undefined' &&
      ('ontouchstart' in window || navigator.maxTouchPoints > 0);

    this.onPauseShortcut = null;
    this.onMapShortcut = null;
    this.onNumberShortcut = null;

    this._bindEvents();
    this._resetBasePosition();
  }

  setMode(mode) {
    this.mode = mode;
    this.updateVisibility(this._currentlyPlaying);
  }

  updateVisibility(isPlaying) {
    this._currentlyPlaying = !!isPlaying;
    if (!this.zoneEl) return;
    const show =
      isPlaying &&
      (this.mode === 'always' || (this.mode === 'auto' && this.isTouchDevice));
    this.zoneEl.classList.toggle('hidden', !show);
    if (!show) this.resetJoystick();
  }

  _resetBasePosition() {
    if (!this.baseEl || !this.thumbEl) return;
    this.baseEl.style.left = '110px';
    this.baseEl.style.top = 'calc(100% - 135px)';
    this.thumbEl.style.transform = 'translate(0px, 0px)';
    this.baseEl.classList.remove('active');
  }

  resetJoystick() {
    this.joyActive = false;
    this.joyTouchId = null;
    this.joyVecX = 0;
    this.joyVecY = 0;
    this._resetBasePosition();
  }

  _bindEvents() {
    // 键盘事件
    window.addEventListener('keydown', (e) => {
      const code = e.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        e.preventDefault();
      }
      this.keys.add(code);

      if (code === 'Escape' || code === 'KeyP') {
        if (this.onPauseShortcut) this.onPauseShortcut();
      } else if (code === 'KeyM') {
        if (this.onMapShortcut) this.onMapShortcut();
      } else if (code === 'Digit1' || code === 'Digit2' || code === 'Digit3') {
        if (this.onNumberShortcut) this.onNumberShortcut(Number(code.slice(-1)) - 1);
      }
    }, { passive: false });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.resetJoystick();
    });

    // iOS Safari 禁止双指缩放与橡皮筋滚动
    document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });
    document.addEventListener('gesturechange', (e) => e.preventDefault(), { passive: false });

    if (!this.zoneEl) return;

    const handleTouchStart = (e) => {
      e.preventDefault();
      if (this.joyActive) return;
      const touch = e.changedTouches[0];
      if (!touch) return;
      this.joyActive = true;
      this.joyTouchId = touch.identifier;
      this.originX = touch.clientX;
      this.originY = touch.clientY;
      this.baseEl.style.left = `${this.originX}px`;
      this.baseEl.style.top = `${this.originY}px`;
      this.baseEl.classList.add('active');
      this._updateThumb(touch.clientX, touch.clientY);
    };

    const handleTouchMove = (e) => {
      if (!this.joyActive) return;
      e.preventDefault();
      for (let i = 0; i < e.changedTouches.length; i++) {
        const touch = e.changedTouches[i];
        if (touch.identifier === this.joyTouchId) {
          this._updateThumb(touch.clientX, touch.clientY);
          break;
        }
      }
    };

    const handleTouchEnd = (e) => {
      if (!this.joyActive) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === this.joyTouchId) {
          this.resetJoystick();
          break;
        }
      }
    };

    this.zoneEl.addEventListener('touchstart', handleTouchStart, { passive: false });
    this.zoneEl.addEventListener('touchmove', handleTouchMove, { passive: false });
    this.zoneEl.addEventListener('touchend', handleTouchEnd, { passive: false });
    this.zoneEl.addEventListener('touchcancel', handleTouchEnd, { passive: false });
  }

  _updateThumb(clientX, clientY) {
    const dx = clientX - this.originX;
    const dy = clientY - this.originY;
    const len = Math.hypot(dx, dy);
    const clamped = Math.min(len, this.maxRadius);
    const nx = len > 1e-4 ? dx / len : 0;
    const ny = len > 1e-4 ? dy / len : 0;
    const tx = nx * clamped;
    const ty = ny * clamped;
    this.thumbEl.style.transform = `translate(${tx}px, ${ty}px)`;

    // 死区滤波
    const ratio = clamped / this.maxRadius;
    if (ratio < 0.12) {
      this.joyVecX = 0;
      this.joyVecY = 0;
    } else {
      this.joyVecX = nx * ratio;
      this.joyVecY = ny * ratio;
    }
  }

  getMoveVector() {
    let x = this.joyVecX;
    let y = this.joyVecY;

    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y += 1;

    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    return { x: clamp(x, -1, 1), y: clamp(y, -1, 1) };
  }
}
