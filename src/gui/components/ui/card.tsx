import { type HTMLAttributes, forwardRef } from 'react';

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  hoverable?: boolean;
}

const Card = forwardRef<HTMLDivElement, CardProps>(
  ({ className, hoverable = false, children, ...props }, ref) => {
    return (
      <div
        ref={ref}
        className={`rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-sm ${
          hoverable
            ? 'cursor-pointer transition-all hover:border-[var(--color-border-hover)] hover:shadow-md'
            : ''
        } ${className ?? ''}`}
        {...props}
      >
        {children}
      </div>
    );
  },
);
Card.displayName = 'Card';

function CardHeader({ className, children, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={`mb-3 flex items-center justify-between ${className ?? ''}`} {...props}>
      {children}
    </div>
  );
}

function CardTitle({ className, children, ...props }: HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3 className={`text-lg font-semibold text-[var(--color-fg)] ${className ?? ''}`} {...props}>
      {children}
    </h3>
  );
}

function CardContent({ className, children, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={`text-sm text-[var(--color-fg-muted)] ${className ?? ''}`} {...props}>
      {children}
    </div>
  );
}

export { Card, CardHeader, CardTitle, CardContent, type CardProps };
