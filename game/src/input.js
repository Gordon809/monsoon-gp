// Monsoon GP — keyboard input. One shared singleton: the game loop reads
// `down` every frame, `pressed` fires once per keydown for menu actions.

export const Input = {
  down: new Set(),
  pressed: new Set(),
  init() {
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.key.length === 1 ? e.key.toLowerCase() : e.key);
      this.down.add(e.key.length === 1 ? e.key.toLowerCase() : e.key);
    });
    window.addEventListener('keyup', (e) => {
      this.down.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key);
    });
    window.addEventListener('blur', () => {
      this.down.clear();
    });
  },
  // Call at the end of each frame so edge presses do not linger.
  endFrame() {
    this.pressed.clear();
  },
  get up() { return this.down.has('ArrowUp') || this.down.has('w'); },
  get brake() { return this.down.has('ArrowDown') || this.down.has('s'); },
  get left() { return this.down.has('ArrowLeft') || this.down.has('a'); },
  get right() { return this.down.has('ArrowRight') || this.down.has('d'); },
  get drift() { return this.down.has(' '); },
  was(key) { return this.pressed.has(key); },
};
