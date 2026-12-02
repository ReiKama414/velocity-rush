export interface Controls { steer: number; throttle: number; brake: number; drift: boolean; nitro: boolean; }

class Input {
  keys = new Set<string>();
  touch = { left: false, right: false, gas: true, brake: false, drift: false, nitro: false, active: false, steerAnalog: 0 };
  steerSmooth = 0;
  onPause: (() => void) | null = null;
  onBlur: (() => void) | null = null;
  onCamera: (() => void) | null = null;
  onReset: (() => void) | null = null;
  autoGas = true;
  tilt = false;

  attach() {
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code);
      if (e.code === 'Escape' || e.code === 'KeyP') this.onPause?.();
      if (e.code === 'KeyC') this.onCamera?.();
      if (e.code === 'KeyR') this.onReset?.();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => { this.keys.clear(); this.onBlur?.(); });
  }

  read(dt: number): Controls {
    const k = this.keys, t = this.touch;
    let target = 0;
    if (k.has('ArrowLeft') || k.has('KeyA') || t.left) target -= 1;
    if (k.has('ArrowRight') || k.has('KeyD') || t.right) target += 1;
    if (t.steerAnalog) target = t.steerAnalog;
    const gp = navigator.getGamepads?.()[0];
    let gpThrottle = 0, gpBrake = 0, gpDrift = false, gpNitro = false;
    if (gp) {
      const ax = gp.axes[0] ?? 0;
      if (Math.abs(ax) > 0.12) target = ax;
      gpThrottle = gp.buttons[7]?.value ?? 0; gpBrake = gp.buttons[6]?.value ?? 0;
      gpDrift = !!gp.buttons[0]?.pressed || !!gp.buttons[5]?.pressed; gpNitro = !!gp.buttons[1]?.pressed || !!gp.buttons[2]?.pressed;
    }
    const rate = Math.abs(target) > 0.01 && Math.sign(target) === Math.sign(this.steerSmooth) || this.steerSmooth === 0 ? 5.5 : 9;
    const ret = Math.abs(target) < 0.01 ? 9 : rate;
    this.steerSmooth += Math.max(-ret * dt, Math.min(ret * dt, target - this.steerSmooth));
    const gas = k.has('ArrowUp') || k.has('KeyW') || (t.active && t.gas && this.autoGas) || t.active && t.gas && false;
    return {
      steer: this.steerSmooth,
      throttle: Math.max(gas ? 1 : 0, gpThrottle),
      brake: Math.max(k.has('ArrowDown') || k.has('KeyS') || t.brake ? 1 : 0, gpBrake),
      drift: k.has('Space') || t.drift || gpDrift,
      nitro: k.has('ShiftLeft') || k.has('ShiftRight') || k.has('KeyN') || t.nitro || gpNitro,
    };
  }
}
export const input = new Input();
