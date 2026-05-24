import { cva, type VariantProps } from 'class-variance-authority';
import { type HTMLAttributes } from 'react';

const iconBoxVariants = cva(
  'inline-flex items-center justify-center rounded-md',
  {
    variants: {
      variant: {
        accent: 'bg-[var(--color-accent)]/10 text-[var(--color-accent)]',
        neutral: 'bg-[var(--color-muted)] text-[var(--color-fg-muted)]',
        custom: '',
      },
      size: {
        sm: 'h-6 w-6 text-xs',
        md: 'h-8 w-8 text-sm',
        lg: 'h-10 w-10 text-base',
        xl: 'h-12 w-12 text-lg',
      },
    },
    defaultVariants: {
      variant: 'accent',
      size: 'md',
    },
  },
);

interface IconBoxProps
  extends HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof iconBoxVariants> {}

function IconBox({ className, variant, size, children, ...props }: IconBoxProps) {
  return (
    <div className={iconBoxVariants({ variant, size, className })} {...props}>
      {children}
    </div>
  );
}

export { IconBox, iconBoxVariants, type IconBoxProps };
