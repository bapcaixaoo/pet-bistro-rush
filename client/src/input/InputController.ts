export interface InputCallbacks {
  onSwapSolo: () => void;
  onRotateNight: () => void;
  onToggleRecipeBook: () => void;
  onToggleMute: () => void;
  onToggleFullscreen: () => void;
  onToggleDebug?: () => void;
  onEscape: () => void;
  onAnyKey: () => void;
}

export class InputController {
  private pressed = new Set<string>();
  private queuedInteract = false;
  private queuedThrow = false;
  private queuedDash = false;
  private callbacks: InputCallbacks;
  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundKeyUp: (e: KeyboardEvent) => void;
  private boundBlur: () => void;
  private boundVis: () => void;

  constructor(callbacks: InputCallbacks) {
    this.callbacks = callbacks;
    this.boundKeyDown = (e) => this.handleKeyDown(e);
    this.boundKeyUp = (e) => this.handleKeyUp(e);
    this.boundBlur = () => this.clearAll();
    this.boundVis = () => {
      if (document.hidden) this.clearAll();
    };
    window.addEventListener('keydown', this.boundKeyDown);
    window.addEventListener('keyup', this.boundKeyUp);
    window.addEventListener('blur', this.boundBlur);
    document.addEventListener('visibilitychange', this.boundVis);
  }

  public clearAll(): void {
    this.pressed.clear();
    this.queuedInteract = false;
    this.queuedThrow = false;
    this.queuedDash = false;
  }

  private isTypingTarget(el: EventTarget | null): boolean {
    if (!(el instanceof HTMLElement)) return false;
    const tag = el.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || el.isContentEditable;
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (this.isTypingTarget(e.target)) return;
    this.callbacks.onAnyKey();

    // Prevent browser scrolling / focus shift on game keys
    if (
      e.code === 'Space' ||
      e.code === 'Tab' ||
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight'
    ) {
      e.preventDefault();
    }

    const isRepeat = e.repeat || this.pressed.has(e.code);
    this.pressed.add(e.code);
    if (isRepeat) return;

    switch (e.code) {
      case 'KeyE':
      case 'Space':
        this.queuedInteract = true;
        break;
      case 'KeyQ':
        this.queuedThrow = true;
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
        this.queuedDash = true;
        break;
      case 'Tab':
        this.callbacks.onSwapSolo();
        break;
      case 'KeyR':
        this.callbacks.onRotateNight();
        break;
      case 'KeyB':
      case 'KeyH':
        this.callbacks.onToggleRecipeBook();
        break;
      case 'KeyM':
        this.callbacks.onToggleMute();
        break;
      case 'KeyF':
        this.callbacks.onToggleFullscreen();
        break;
      case 'F9':
        e.preventDefault();
        this.callbacks.onToggleDebug?.();
        break;
      case 'Escape':
        this.clearAll();
        this.callbacks.onEscape();
        break;
      default:
        break;
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.pressed.delete(e.code);
  }

  public sampleAndConsume() {
    let mx = 0;
    let my = 0;
    if (this.pressed.has('KeyA') || this.pressed.has('ArrowLeft')) mx -= 1;
    if (this.pressed.has('KeyD') || this.pressed.has('ArrowRight')) mx += 1;
    if (this.pressed.has('KeyW') || this.pressed.has('ArrowUp')) my -= 1;
    if (this.pressed.has('KeyS') || this.pressed.has('ArrowDown')) my += 1;

    const interactHeld = this.pressed.has('KeyE') || this.pressed.has('Space');
    const out = {
      mx,
      my,
      interactPressed: this.queuedInteract,
      interactHeld,
      throwPressed: this.queuedThrow,
      dashPressed: this.queuedDash,
    };
    this.queuedInteract = false;
    this.queuedThrow = false;
    this.queuedDash = false;
    return out;
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('keyup', this.boundKeyUp);
    window.removeEventListener('blur', this.boundBlur);
    document.removeEventListener('visibilitychange', this.boundVis);
    this.clearAll();
  }
}
