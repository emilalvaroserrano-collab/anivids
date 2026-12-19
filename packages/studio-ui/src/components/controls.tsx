import {ChevronDown} from 'lucide-preact';
import type {ComponentChildren, JSX} from 'preact';

export function IconButton({
  title,
  active,
  onClick,
  children,
  class: className = '',
}: {
  title: string;
  active?: boolean;
  onClick: () => void;
  children: ComponentChildren;
  class?: string;
}) {
  return (
    <button
      type="button"
      class={`icon-button ${active ? 'is-active' : ''} ${className}`}
      title={title}
      aria-label={title}
      aria-pressed={active}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

export function Slider({
  label,
  value,
  min,
  max,
  step,
  format = String,
  onInput,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format?: (value: number) => string;
  onInput: (value: number) => void;
}) {
  const percent = ((value - min) / (max - min)) * 100;
  return (
    <label class="slider">
      <span class="slider-label">{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        // A CSS custom property, so it cannot be camelCase.
        // eslint-disable-next-line @typescript-eslint/naming-convention
        style={{'--fill': `${percent}%`} as JSX.CSSProperties}
        onInput={event => onInput(Number(event.currentTarget.value))}
      />
      <span class="slider-value">{format(value)}</span>
    </label>
  );
}

export function Select<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly {value: T; label: string}[];
  onChange: (value: T) => void;
}) {
  return (
    <label class="select">
      <span class="visually-hidden">{label}</span>
      <select
        value={value}
        onChange={event => onChange(event.currentTarget.value as T)}
      >
        {options.map(option => (
          <option value={option.value}>{option.label}</option>
        ))}
      </select>
      <ChevronDown size={16} aria-hidden />
    </label>
  );
}

export function Toggle({
  label,
  checked,
  onChange,
  icon,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  icon?: ComponentChildren;
}) {
  return (
    <label class={`toggle ${checked ? 'is-on' : ''}`}>
      <input
        type="checkbox"
        checked={checked}
        onChange={event => onChange(event.currentTarget.checked)}
      />
      {icon}
      <span>{label}</span>
      <span class="toggle-track" aria-hidden />
    </label>
  );
}

export function Section({
  id,
  title,
  active,
  children,
}: {
  id: string;
  title: string;
  active?: boolean;
  children: ComponentChildren;
}) {
  return (
    <section
      id={`section-${id}`}
      class={`tool-section ${active ? 'is-active' : ''}`}
    >
      <h3>{title}</h3>
      {children}
    </section>
  );
}

export function PropertyList({
  rows,
}: {
  rows: readonly (readonly [string, ComponentChildren])[];
}) {
  return (
    <dl class="property-list">
      {rows.map(([key, value]) => (
        <>
          <dt>{key}</dt>
          <dd>{value}</dd>
        </>
      ))}
    </dl>
  );
}
