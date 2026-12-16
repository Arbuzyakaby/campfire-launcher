import { useCallback, useEffect, useRef, useState } from "react";

/* ==========================================================================
   1. Tactile Toggle Switch (Ползунок-переключатель)
   ========================================================================== */
interface ToggleSwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label?: string;
  title?: string;
  disabled?: boolean;
}

export function ToggleSwitch({
  checked,
  onChange,
  label,
  title,
  disabled,
}: ToggleSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label ?? title}
      title={title}
      disabled={disabled}
      className={`cf-switch ${checked ? "is-on" : ""}`}
      onClick={() => !disabled && onChange(!checked)}
    >
      <span className="cf-switch-track">
        <span className="cf-switch-glow" />
        <span className="cf-switch-thumb">
          <span className="cf-switch-dot" />
        </span>
      </span>
    </button>
  );
}

/* ==========================================================================
   2. Precision Range Slider (Native <input type="range"> + glowing fill)
   ========================================================================== */
interface RangeSliderProps {
  id?: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (val: number) => void;
  onCommit?: (val: number) => void;
  valueText?: string;
  ticks?: { value: number; label: string }[];
}

export function RangeSlider({
  id,
  min,
  max,
  step,
  value,
  onChange,
  onCommit,
  valueText,
  ticks,
}: RangeSliderProps) {
  const pct = Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));

  return (
    <div className="cf-slider-wrap">
      <div className="cf-slider-track-shell">
        <input
          id={id}
          type="range"
          className="cf-range"
          min={min}
          max={max}
          step={step}
          value={value}
          aria-valuetext={valueText}
          style={
            {
              "--attr-min": min,
              "--attr-max": max,
              "--control-value": value,
              "--slider-progress": `${pct}%`,
            } as React.CSSProperties
          }
          onChange={(e) => onChange(Number(e.target.value))}
          onMouseUp={(e) =>
            onCommit?.(Number((e.target as HTMLInputElement).value))
          }
          onTouchEnd={(e) =>
            onCommit?.(Number((e.target as HTMLInputElement).value))
          }
          onKeyUp={(e) =>
            onCommit?.(Number((e.target as HTMLInputElement).value))
          }
        />
      </div>
      {ticks && ticks.length > 0 && (
        <div className="cf-slider-ticks">
          {ticks.map((t) => {
            const active = value >= t.value;
            return (
              <button
                key={t.value}
                type="button"
                className={`cf-slider-tick ${active ? "is-active" : ""}`}
                onClick={() => {
                  onChange(t.value);
                  onCommit?.(t.value);
                }}
              >
                <span className="cf-tick-mark" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ==========================================================================
   3. Interactive Rotary Dial / Knob (Крутилка с подсветкой и скроллом)
   ========================================================================== */
interface RotaryKnobProps {
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (val: number) => void;
  onCommit?: (val: number) => void;
  label: string;
  displayValue: string;
  unit?: string;
}

export function RotaryKnob({
  min,
  max,
  step,
  value,
  onChange,
  onCommit,
  label,
  displayValue,
  unit,
}: RotaryKnobProps) {
  const [dragging, setDragging] = useState(false);
  const draggingRef = useRef(false);
  const knobRef = useRef<HTMLDivElement>(null);
  const startYRef = useRef(0);
  const startValRef = useRef(value);
  const latestValRef = useRef(value);

  const ratio = Math.max(0, Math.min(1, (value - min) / (max - min)));
  // Sweep from -135deg to +135deg (270deg total arc)
  const angleDeg = -135 + ratio * 270;
  const arcPct = ratio * 75; // 270deg is 75% of 360deg

  const clampAndSnap = useCallback(
    (raw: number) => {
      const clamped = Math.max(min, Math.min(max, raw));
      return Math.round(clamped / step) * step;
    },
    [min, max, step]
  );

  useEffect(() => {
    const el = knobRef.current;
    if (!el) return;
    function onWheelNative(e: WheelEvent) {
      e.preventDefault();
      const dir = e.deltaY < 0 ? 1 : -1;
      const next = clampAndSnap(value + dir * step);
      if (next !== value) {
        onChange(next);
        onCommit?.(next);
      }
    }
    el.addEventListener("wheel", onWheelNative, { passive: false });
    return () => el.removeEventListener("wheel", onWheelNative);
  }, [value, step, clampAndSnap, onChange, onCommit]);

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingRef.current = true;
    setDragging(true);
    startYRef.current = e.clientY;
    startValRef.current = value;
    latestValRef.current = value;
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!draggingRef.current) return;
    const dy = startYRef.current - e.clientY; // drag up increases value
    const range = max - min;
    const delta = (dy / 160) * range;
    const next = clampAndSnap(startValRef.current + delta);
    if (next !== latestValRef.current) {
      latestValRef.current = next;
      onChange(next);
    }
  }

  function handlePointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDragging(false);
    onCommit?.(latestValRef.current);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key === "ArrowUp" || e.key === "ArrowRight") {
      e.preventDefault();
      const next = clampAndSnap(value + step);
      onChange(next);
      onCommit?.(next);
    } else if (e.key === "ArrowDown" || e.key === "ArrowLeft") {
      e.preventDefault();
      const next = clampAndSnap(value - step);
      onChange(next);
      onCommit?.(next);
    }
  }

  return (
    <div className="cf-knob-container">
      <div
        ref={knobRef}
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={`${displayValue} ${unit ?? ""}`.trim()}
        className={`cf-knob ${dragging ? "is-dragging" : ""}`}
        style={
          {
            "--knob-arc": `${arcPct}%`,
            "--knob-angle": `${angleDeg}deg`,
          } as React.CSSProperties
        }
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onKeyDown={handleKeyDown}
        title="Потяни вверх/вниз или прокрути колёсиком"
      >
        <div className="cf-knob-arc" />
        <div className="cf-knob-cap">
          <div className="cf-knob-pointer-wrap">
            <span className="cf-knob-pointer" />
          </div>
          <div className="cf-knob-readout">
            <span className="cf-knob-val">{displayValue}</span>
            {unit && <span className="cf-knob-unit">{unit}</span>}
          </div>
        </div>
      </div>
      <span className="cf-knob-hint">Тяни или крути колесо</span>
    </div>
  );
}

/* ==========================================================================
   4. Semantic Progress Ring (<progress> + conic-gradient)
   ========================================================================== */
interface ProgressRingProps {
  value: number; // 0..100
  size?: number;
}

export function ProgressRing({ value, size = 34 }: ProgressRingProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div
      className="cf-ring-wrap"
      style={{ width: size, height: size }}
    >
      <progress
        className="cf-progress-ring"
        value={clamped}
        max={100}
        aria-label="Прогресс загрузки"
        aria-valuetext={`${clamped}%`}
        style={
          {
            "--value": clamped,
            "--size": `${size}px`,
            "--thickness": "4px",
          } as React.CSSProperties
        }
      />
      <span className="cf-ring-text" aria-hidden="true">
        {clamped}%
      </span>
    </div>
  );
}
