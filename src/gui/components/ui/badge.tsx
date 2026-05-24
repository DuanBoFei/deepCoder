import { cva, type VariantProps } from 'class-variance-authority';
import { type HTMLAttributes } from 'react';

const badgeVariants = cva(
  'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium transition-colors',
  {
    variants: {
      variant: {
        default: 'bg-[var(--color-muted)] text-[var(--color-fg-muted)]',
        accent: 'bg-[var(--color-accent)]/10 text-[var(--color-accent)]',
        success: 'bg-[var(--color-success-bg)] text-[var(--color-success)]',
        warn: 'bg-[var(--color-warn-bg)] text-[var(--color-warn)]',
        danger: 'bg-[var(--color-danger-bg)] text-[var(--color-danger)]',
      },
      size: {
        sm: 'text-2xs px-1.5 py-0',
        md: 'text-xs px-2 py-0.5',
      },
      shape: {
        pill: 'rounded-full',
        rect: 'rounded-sm',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'md',
      shape: 'pill',
    },
  },
);

interface BadgeProps
  extends HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, size, shape, children, ...props }: BadgeProps) {
  return (
    <span className={badgeVariants({ variant, size, shape, className })} {...props}>
      {children}
    </span>
  );
}

export { Badge, badgeVariants, type BadgeProps };
