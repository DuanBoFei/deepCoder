import { type HTMLAttributes } from 'react';

interface ToggleOption<T extends string = string> {
  value: T;
  label: string;
}

interface ToggleProps<T extends string = string>
  extends Omit<HTMLAttributes<HTMLDivElement>, 'onChange'> {
  options: ToggleOption<T>[];
  value: T;
  onChange: (value: T) => void;
}

function Toggle<T extends string = string>({
  options,
  value,
  onChange,
  className,
  ...props
}: ToggleProps<T>) {
  return (
    <div
      className={`inline-flex rounded-md border border-[var(--color-border)] bg-[var(--color-muted)] p-0.5 ${className ?? ''}`}
      role="radiogroup"
      {...props}
    >
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          role="radio"
          aria-checked={value === opt.value}
          className={`rounded-sm px-3 py-1.5 text-xs font-medium transition-all ${
            value === opt.value
              ? 'bg-[var(--color-surface)] text-[var(--color-fg)] shadow-sm'
              : 'text-[var(--color-fg-muted)] hover:text-[var(--color-fg)]'
          }`}
          onClick={() => onChange(opt.value)}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

export { Toggle, type ToggleProps, type ToggleOption };
