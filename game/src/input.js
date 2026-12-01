// Emberfall Isle — keyboard and mouse input.
// One clear job: turn browser events into a plain state object the game reads.
export class Input {
  constructor(canvas) {
    this.left = false;
    this.right = false;
    this.up = false;
    this.down = false;
    this.sprint = false;
    /** Keys pressed since the last read (edge-triggered actions). */
    this.pressed = new Set();
    /** Mouse position in canvas pixels. */
    this.mouseX = 0;
    this.mouseY = 0;
    this.mouseClicked = false;
    this.canvas = canvas;
    this.attach();
  }

  attach() {
    const down = (e) => {
      if (e.repeat) return;
      this.pressed.add(e.key.toLowerCase());
      this.setKey(e.key.toLowerCase(), true);
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(e.key.toLowerCase())) {
        e.preventDefault();
      }
    };
    const up = (e) => this.setKey(e.key.toLowerCase(), false);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', () => {
      this.left = this.right = this.up = this.down = this.sprint = false;
    });
    this.canvas.addEventListener('mousemove', (e) => {
      const r = this.canvas.getBoundingClientRect();
      this.mouseX = e.clientX - r.left;
      this.mouseY = e.clientY - r.top;
    });
    this.canvas.addEventListener('mousedown', (e) => {
      const r = this.canvas.getBoundingClientRect();
      this.mouseX = e.clientX - r.left;
      this.mouseY = e.clientY - r.top;
      this.mouseClicked = true;
    });
  }

  setKey(key, value) {
    if (key === 'a' || key === 'arrowleft') this.left = value;
    if (key === 'd' || key === 'arrowright') this.right = value;
    if (key === 'w' || key === 'arrowup') this.up = value;
    if (key === 's' || key === 'arrowdown') this.down = value;
    if (key === 'shift') this.sprint = value;
  }

  /** True once for the frame the key went down. */
  wasPressed(key) {
    return this.pressed.has(key.toLowerCase());
  }

  /** Clear edge-triggered state at the end of each frame. */
  endFrame() {
    this.pressed.clear();
    this.mouseClicked = false;
  }
}
