// Interactive Cubic-Bezier Curve Editor for CSS timing functions

export const CURVE_PRESETS = [
  { label: 'Slow-Out', value: 'cubic-bezier(0.22, 1, 0.36, 1)' },
  { label: 'Slow-In', value: 'cubic-bezier(0.55, 0, 1, 0.45)' },
  { label: 'Ease-In-Out', value: 'ease-in-out' },
  { label: 'Overshoot', value: 'cubic-bezier(0.34, 1.56, 0.64, 1)' },
  { label: 'Anticipation', value: 'cubic-bezier(0.68, -0.45, 0.32, 1.25)' },
  { label: 'Linéaire', value: 'linear' },
  { label: 'Steps (Pose)', value: 'steps(1, end)' }
];

export function parseTimingToBezier(timingStr) {
  const s = (timingStr || 'ease').trim().toLowerCase();
  if (s === 'linear') return [0, 0, 1, 1];
  if (s === 'ease') return [0.25, 0.1, 0.25, 1];
  if (s === 'ease-in') return [0.42, 0, 1, 1];
  if (s === 'ease-out') return [0, 0, 0.58, 1];
  if (s === 'ease-in-out') return [0.42, 0, 0.58, 1];
  const m = s.match(/cubic-bezier\(\s*([^,]+),\s*([^,]+),\s*([^,]+),\s*([^)]+)\)/);
  if (m) {
    return [parseFloat(m[1]), parseFloat(m[2]), parseFloat(m[3]), parseFloat(m[4])];
  }
  return null;
}

export class CurveEditor {
  constructor(containerEl, onChange) {
    this.container = containerEl;
    this.onChange = onChange || (() => {});
    this.value = 'cubic-bezier(0.22, 1, 0.36, 1)';
    this.points = [0.22, 1, 0.36, 1];
    this.dragging = null;
    this._render();
  }

  setValue(timingStr) {
    this.value = timingStr || 'ease';
    const bez = parseTimingToBezier(this.value);
    if (bez) {
      this.points = bez;
    }
    this._updateVisual();
  }

  _render() {
    this.container.innerHTML = `
      <div class="curve-editor-wrap">
        <svg class="curve-svg" viewBox="-20 -40 160 200" width="100%" height="145">
          <defs>
            <pattern id="curve-grid" width="24" height="24" patternUnits="userSpaceOnUse">
              <path d="M 24 0 L 0 0 0 24" fill="none" stroke="rgba(255,255,255,0.06)" stroke-width="1"/>
            </pattern>
          </defs>
          <rect x="0" y="0" width="120" height="120" fill="url(#curve-grid)" stroke="rgba(255,255,255,0.16)" stroke-width="1"/>
          <line x1="0" y1="120" x2="120" y2="0" stroke="rgba(255,255,255,0.12)" stroke-dasharray="3 3"/>
          <line class="curve-handle-line-1" x1="0" y1="120" x2="26" y2="0" stroke="#e07a5f" stroke-width="1.5"/>
          <line class="curve-handle-line-2" x1="120" y1="0" x2="43" y2="0" stroke="#f2cc8f" stroke-width="1.5"/>
          <path class="curve-path" d="M 0 120 C 26 0, 43 0, 120 0" fill="none" stroke="#6ee7b7" stroke-width="2.5"/>
          <circle cx="0" cy="120" r="3.5" fill="#94a3b8"/>
          <circle cx="120" cy="0" r="3.5" fill="#94a3b8"/>
          <circle class="curve-pt curve-pt-1" data-pt="1" cx="26" cy="0" r="6" fill="#e07a5f" stroke="#111" stroke-width="1.5"/>
          <circle class="curve-pt curve-pt-2" data-pt="2" cx="43" cy="0" r="6" fill="#f2cc8f" stroke="#111" stroke-width="1.5"/>
        </svg>
        <div class="curve-presets-row">
          ${CURVE_PRESETS.map(p => `<button type="button" class="chip-btn" data-curve="${p.value}">${p.label}</button>`).join('')}
        </div>
        <div class="curve-readout">
          <input type="text" class="input-sm curve-text-input" value="${this.value}" spellcheck="false" />
        </div>
      </div>
    `;

    this.svg = this.container.querySelector('.curve-svg');
    this.pathEl = this.container.querySelector('.curve-path');
    this.line1 = this.container.querySelector('.curve-handle-line-1');
    this.line2 = this.container.querySelector('.curve-handle-line-2');
    this.pt1 = this.container.querySelector('.curve-pt-1');
    this.pt2 = this.container.querySelector('.curve-pt-2');
    this.textInput = this.container.querySelector('.curve-text-input');

    this.container.querySelectorAll('[data-curve]').forEach(btn => {
      btn.addEventListener('click', () => {
        const val = btn.getAttribute('data-curve');
        this.setValue(val);
        this.onChange(val);
      });
    });

    this.textInput.addEventListener('change', () => {
      const val = this.textInput.value.trim();
      if (val) {
        this.setValue(val);
        this.onChange(val);
      }
    });

    const onPointerMove = (e) => {
      if (!this.dragging) return;
      const rect = this.svg.getBoundingClientRect();
      // map viewBox -20..140 (width 160), -40..160 (height 200)
      const vx = ((e.clientX - rect.left) / rect.width) * 160 - 20;
      const vy = ((e.clientY - rect.top) / rect.height) * 200 - 40;
      const nx = Math.max(0, Math.min(1, vx / 120));
      const ny = Math.max(-0.5, Math.min(1.6, 1 - vy / 120));

      if (this.dragging === 1) {
        this.points[0] = Number(nx.toFixed(2));
        this.points[1] = Number(ny.toFixed(2));
      } else {
        this.points[2] = Number(nx.toFixed(2));
        this.points[3] = Number(ny.toFixed(2));
      }
      this.value = `cubic-bezier(${this.points.join(', ')})`;
      this._updateVisual();
      this.onChange(this.value);
    };

    const onPointerUp = () => {
      this.dragging = null;
    };

    this.pt1.addEventListener('pointerdown', (e) => { e.preventDefault(); this.dragging = 1; });
    this.pt2.addEventListener('pointerdown', (e) => { e.preventDefault(); this.dragging = 2; });
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    this._updateVisual();
  }

  _updateVisual() {
    if (!this.textInput) return;
    this.textInput.value = this.value;
    const isSteps = this.value.toLowerCase().startsWith('steps(');
    if (isSteps) {
      const m = this.value.match(/steps\((\d+)/);
      const n = Math.max(1, parseInt(m ? m[1] : '1', 10));
      let d = 'M 0 120';
      for (let i = 0; i < n; i++) {
        const x0 = (i / n) * 120;
        const x1 = ((i + 1) / n) * 120;
        const y = 120 - ((i + 1) / n) * 120;
        d += ` L ${x0.toFixed(1)} ${y.toFixed(1)} L ${x1.toFixed(1)} ${y.toFixed(1)}`;
      }
      this.pathEl.setAttribute('d', d);
      this.line1.style.display = 'none';
      this.line2.style.display = 'none';
      this.pt1.style.display = 'none';
      this.pt2.style.display = 'none';
    } else {
      this.line1.style.display = '';
      this.line2.style.display = '';
      this.pt1.style.display = '';
      this.pt2.style.display = '';
      const [x1, y1, x2, y2] = this.points;
      const sx1 = x1 * 120;
      const sy1 = (1 - y1) * 120;
      const sx2 = x2 * 120;
      const sy2 = (1 - y2) * 120;
      this.pathEl.setAttribute('d', `M 0 120 C ${sx1} ${sy1}, ${sx2} ${sy2}, 120 0`);
      this.line1.setAttribute('x2', sx1);
      this.line1.setAttribute('y2', sy1);
      this.line2.setAttribute('x2', sx2);
      this.line2.setAttribute('y2', sy2);
      this.pt1.setAttribute('cx', sx1);
      this.pt1.setAttribute('cy', sy1);
      this.pt2.setAttribute('cx', sx2);
      this.pt2.setAttribute('cy', sy2);
    }
  }
}
