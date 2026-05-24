import { cva, type VariantProps } from 'class-variance-authority';
import { forwardRef, type TextareaHTMLAttributes } from 'react';

const inputVariants = cva(
  'flex w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-fg)] placeholder:text-[var(--color-fg-muted)] transition-all file:border-0 file:bg-transparent file:text-sm file:font-medium focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50',
  {
    variants: {
      variant: {
        default: '',
        error: 'border-[var(--color-danger)] focus-visible:ring-[var(--color-danger)]',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

interface TextareaProps
  extends TextareaHTMLAttributes<HTMLTextAreaElement>,
    VariantProps<typeof inputVariants> {
  /** Max character count for display only */
  maxChars?: number;
}

const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, variant, maxChars, value, onChange, ...props }, ref) => {
    const charCount = typeof value === 'string' ? value.length : 0;
    return (
      <div className="relative w-full">
        <textarea
          className={inputVariants({ variant, className })}
          ref={ref}
          value={value}
          onChange={onChange}
          rows={3}
          {...props}
        />
        {maxChars !== undefined && (
          <span
            className={`absolute bottom-2 right-3 text-xs ${
              charCount > maxChars
                ? 'text-[var(--color-danger)]'
                : 'text-[var(--color-fg-muted)]'
            }`}
          >
            {charCount}/{maxChars}
          </span>
        )}
      </div>
    );
  },
);
Textarea.displayName = 'Textarea';

export { Textarea, inputVariants, type TextareaProps };
