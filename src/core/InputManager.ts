import type { InputState } from './types';

export type MouseSteeringMode = 'direct' | 'vjoy';

export interface InputCallbacks {
  onToggleCamera?: () => void;
  onToggleCoupled?: () => void;
  onCycleTarget?: () => void;
  onToggleHelp?: () => void;
  onTogglePerf?: () => void;
  onToggleMouseMode?: (mode: MouseSteeringMode) => void;
  onStabilize?: () => void;
  onDockToggle?: () => void;
  onToggleMute?: () => void;
  onToggleSupercruise?: () => void;
  onScannerPing?: () => void;
  onToggleAtlas?: () => void;
  onToggleGalaxyMap?: () => void;
  onToggleStationMenu?: () => void;
  onToggleSettings?: () => void;
  onFirstUserGesture?: () => void;
}

/**
 * Responsive 6DOF Space Flight Input Manager.
 * Default mouse mode is `direct` (rate steering that auto-centers smoothly the moment
 * mouse/touchpad motion stops — zero endless spinning). Players can press [M] to switch
 * to `vjoy` (persistent Star Citizen virtual joystick) at any time.
 */
export class InputManager {
  private readonly keys = new Set<string>();
  private readonly callbacks: InputCallbacks;
  private readonly canvas: HTMLCanvasElement;

  public pointerLocked = false;
  public mouseMode: MouseSteeringMode = 'direct';
  public mouseGimbalX = 0; // -1..1 reticle visual offset (+right)
  public mouseGimbalY = 0; // -1..1 reticle visual offset (+down)

  private directYawAccum = 0;
  private directPitchAccum = 0;
  private freeLookDeltaX = 0;
  private freeLookDeltaY = 0;
  private rawLookDeltaX = 0;
  private rawLookDeltaY = 0;
  private isMouseDragging = false;
  private invertPitch = false;
  private mouseSensitivity = 1.0;
  private modalOpen = false;
  private gestureFired = false;

  constructor(canvas: HTMLCanvasElement, callbacks: InputCallbacks = {}) {
    this.canvas = canvas;
    this.callbacks = callbacks;
    this.bindEvents();
  }

  public setMouseSensitivity(val: number): void {
    this.mouseSensitivity = Math.max(0.35, Math.min(2.5, val));
  }

  public setInvertPitch(invert: boolean): void {
    this.invertPitch = invert;
  }

  public setModalOpen(open: boolean): void {
    this.modalOpen = open;
    if (open) {
      this.keys.clear();
      this.centerGimbal();
      if (document.pointerLockElement && document.exitPointerLock) {
        document.exitPointerLock();
      }
    }
  }

  public requestPointerLock(): void {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    if (document.pointerLockElement !== this.canvas && this.canvas.requestPointerLock) {
      try {
        const res = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') {
          res.catch(() => {
            // Embedded webview / iframe may disallow pointer lock; drag & keyboard remain active
          });
        }
      } catch {
        // Fallback: unlocked drag/keyboard mode remains fully functional
      }
    }
  }

  public toggleMouseMode(): MouseSteeringMode {
    this.mouseMode = this.mouseMode === 'direct' ? 'vjoy' : 'direct';
    this.centerGimbal();
    return this.mouseMode;
  }

  public centerGimbal(): void {
    this.mouseGimbalX = 0;
    this.mouseGimbalY = 0;
    this.directYawAccum = 0;
    this.directPitchAccum = 0;
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
    window.addEventListener('mousemove', this.handleMouseMove);
    this.canvas.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mouseup', this.handleMouseUp);
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
    window.removeEventListener('mousemove', this.handleMouseMove);
    this.canvas.removeEventListener('mousedown', this.handleMouseDown);
    window.removeEventListener('mouseup', this.handleMouseUp);
  }

  private handlePointerLockChange = (): void => {
    this.pointerLocked = document.pointerLockElement === this.canvas;
    if (!this.pointerLocked) {
      this.centerGimbal();
    }
  };

  private handleBlur = (): void => {
    this.keys.clear();
    this.centerGimbal();
    this.isMouseDragging = false;
  };

  private handleMouseDown = (e: MouseEvent): void => {
    if (!this.gestureFired) {
      this.gestureFired = true;
      this.callbacks.onFirstUserGesture?.();
    }
    if (e.button === 0) {
      this.isMouseDragging = true;
      if (!this.pointerLocked) {
        this.requestPointerLock();
      }
    }
  };

  private handleMouseUp = (e: MouseEvent): void => {
    if (e.button === 0) {
      this.isMouseDragging = false;
    }
  };

  /**
   * Processes mouse delta (also directly callable by automated regression tests).
   */
  public pushMouseDelta(dx: number, dy: number, isAltHeld = false): void {
    if (this.modalOpen) return;
    const sdx = dx * this.mouseSensitivity;
    const sdy = dy * this.mouseSensitivity;
    this.rawLookDeltaX += sdx;
    this.rawLookDeltaY += sdy;

    if (isAltHeld) {
      this.freeLookDeltaX += sdx;
      this.freeLookDeltaY += sdy;
      return;
    }

    const ySign = this.invertPitch ? -1 : 1;

    if (this.mouseMode === 'direct') {
      // Smooth direct flight steering: mouse velocity commands turn rate and auto-centers on stop
      const directGain = 0.0085;
      this.directYawAccum = Math.max(-1, Math.min(1, this.directYawAccum + sdx * directGain));
      this.directPitchAccum = Math.max(
        -1,
        Math.min(1, this.directPitchAccum + sdy * directGain * ySign)
      );
      this.mouseGimbalX = this.directYawAccum;
      this.mouseGimbalY = this.directPitchAccum;
    } else {
      // Persistent Star Citizen virtual joystick mode
      const vjoySens = 0.0024;
      this.mouseGimbalX = Math.max(-1, Math.min(1, this.mouseGimbalX + sdx * vjoySens));
      this.mouseGimbalY = Math.max(-1, Math.min(1, this.mouseGimbalY + sdy * vjoySens * ySign));
    }
  }

  private handleMouseMove = (e: MouseEvent): void => {
    const active = this.pointerLocked || this.isMouseDragging;
    if (!active) return;

    // Guard against huge browser pointer-lock spike on first frame
    const dx = Math.max(-140, Math.min(140, e.movementX));
    const dy = Math.max(-140, Math.min(140, e.movementY));
    const altHeld = this.keys.has('AltLeft') || this.keys.has('AltRight');
    this.pushMouseDelta(dx, dy, altHeld);
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (!this.gestureFired) {
      this.gestureFired = true;
      this.callbacks.onFirstUserGesture?.();
    }
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) {
      e.preventDefault();
    }
    if (e.repeat) return;

    this.keys.add(e.code);

    switch (e.code) {
      case 'KeyG':
        this.callbacks.onDockToggle?.();
        break;
      case 'KeyB':
        this.callbacks.onToggleGalaxyMap?.();
        break;
      case 'KeyU':
        this.callbacks.onToggleMute?.();
        break;
      case 'KeyV':
        this.callbacks.onToggleCamera?.();
        break;
      case 'KeyC':
        this.callbacks.onToggleCoupled?.();
        break;
      case 'KeyT':
        this.callbacks.onCycleTarget?.();
        break;
      case 'KeyM': {
        const nextMode = this.toggleMouseMode();
        this.callbacks.onToggleMouseMode?.(nextMode);
        break;
      }
      case 'KeyH':
        this.callbacks.onToggleHelp?.();
        break;
      case 'F3':
        e.preventDefault();
        this.callbacks.onTogglePerf?.();
        break;
      case 'KeyR':
        this.centerGimbal();
        this.callbacks.onStabilize?.();
        break;
      case 'KeyJ':
        this.callbacks.onToggleSupercruise?.();
        break;
      case 'Tab':
        this.callbacks.onScannerPing?.();
        break;
      case 'KeyI':
        this.callbacks.onToggleAtlas?.();
        break;
      case 'KeyK':
        this.callbacks.onToggleStationMenu?.();
        break;
      case 'Escape':
        this.callbacks.onToggleSettings?.();
        break;
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  public sample(dt: number): InputState {
    if (this.modalOpen) {
      this.freeLookDeltaX = 0;
      this.freeLookDeltaY = 0;
      this.rawLookDeltaX = 0;
      this.rawLookDeltaY = 0;
      return {
        throttleForward: 0,
        strafeRight: 0,
        strafeUp: 0,
        pitch: 0,
        yaw: 0,
        roll: 0,
        boost: false,
        brake: false,
        freeLook: false,
        freeLookDeltaX: 0,
        freeLookDeltaY: 0,
        lookDeltaX: 0,
        lookDeltaY: 0,
        sprint: false,
      };
    }
    if (this.mouseMode === 'direct') {
      // Rapid spring return to zero when mouse stops moving -> zero uncontrolled spin!
      const decay = Math.exp(-11.0 * dt);
      this.directYawAccum *= decay;
      this.directPitchAccum *= decay;
      if (Math.abs(this.directYawAccum) < 0.004) this.directYawAccum = 0;
      if (Math.abs(this.directPitchAccum) < 0.004) this.directPitchAccum = 0;
      this.mouseGimbalX = this.directYawAccum;
      this.mouseGimbalY = this.directPitchAccum;
    } else if (!this.pointerLocked && !this.isMouseDragging) {
      // In VJoy mode, recenter when pointer lock released
      const decay = Math.exp(-6.0 * dt);
      this.mouseGimbalX *= decay;
      this.mouseGimbalY *= decay;
      if (Math.abs(this.mouseGimbalX) < 0.005) this.mouseGimbalX = 0;
      if (Math.abs(this.mouseGimbalY) < 0.005) this.mouseGimbalY = 0;
    }

    const shapeStick = (v: number, dz: number): number => {
      const abs = Math.abs(v);
      if (abs < dz) return 0;
      const scaled = (abs - dz) / (1 - dz);
      return Math.sign(v) * (scaled * 0.55 + scaled * scaled * 0.45);
    };

    const throttleForward = (this.keys.has('KeyW') ? 1 : 0) - (this.keys.has('KeyS') ? 1 : 0);
    const strafeRight = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
    const strafeUp =
      (this.keys.has('Space') ? 1 : 0) -
      (this.keys.has('ControlLeft') || this.keys.has('ControlRight') ? 1 : 0);
    const roll = (this.keys.has('KeyQ') ? 1 : 0) - (this.keys.has('KeyE') ? 1 : 0);

    // Arrow keys aligned identically with mouse:
    // ArrowUp = nose UP (+pitch), ArrowDown = nose DOWN (-pitch), ArrowLeft = yaw LEFT (+yaw), ArrowRight = yaw RIGHT (-yaw)
    const keyPitch = (this.keys.has('ArrowUp') ? 1 : 0) - (this.keys.has('ArrowDown') ? 1 : 0);
    const keyYaw = (this.keys.has('ArrowLeft') ? 1 : 0) - (this.keys.has('ArrowRight') ? 1 : 0);

    const dz = this.mouseMode === 'direct' ? 0.01 : 0.05;
    const mousePitch = -shapeStick(this.mouseGimbalY, dz);
    const mouseYaw = -shapeStick(this.mouseGimbalX, dz);

    const pitch = Math.max(-1, Math.min(1, mousePitch + keyPitch));
    const yaw = Math.max(-1, Math.min(1, mouseYaw + keyYaw));

    const freeLook = this.keys.has('AltLeft') || this.keys.has('AltRight');
    const flx = this.freeLookDeltaX;
    const fly = this.freeLookDeltaY;
    this.freeLookDeltaX = 0;
    this.freeLookDeltaY = 0;

    const ldx = this.rawLookDeltaX;
    const ldy = this.rawLookDeltaY;
    this.rawLookDeltaX = 0;
    this.rawLookDeltaY = 0;

    const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');

    return {
      throttleForward,
      strafeRight,
      strafeUp,
      pitch,
      yaw,
      roll,
      boost: sprint,
      brake: this.keys.has('KeyX'),
      freeLook,
      freeLookDeltaX: flx,
      freeLookDeltaY: fly,
      lookDeltaX: ldx,
      lookDeltaY: ldy,
      sprint,
    };
  }
}
