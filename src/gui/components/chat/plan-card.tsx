'use client';

import type { PlanEvent, PlanApprovalInterrupt } from '@/agent/stream-events';
import { Card, CardHeader, CardTitle, CardContent } from '@/gui/components/ui/card';
import { Badge } from '@/gui/components/ui/badge';
import { Button } from '@/gui/components/ui/button';
import { IconBox } from '@/gui/components/ui/icon-box';

type PlanData = PlanEvent['plan'] | PlanApprovalInterrupt;

function normalizePlan(p: PlanData) {
  if ('planId' in p) {
    return { id: p.planId, title: p.title, steps: p.steps, affectedFiles: p.affectedFiles, rawMarkdown: p.rawMarkdown };
  }
  return p;
}

interface PlanCardProps {
  plan: PlanData;
  onApprove: () => void;
  onReject: () => void;
  onModify: (markdown: string) => void;
  onRegenerate: () => void;
}

export function PlanCard({ plan: rawPlan, onApprove, onReject, onModify, onRegenerate }: PlanCardProps) {
  const plan = normalizePlan(rawPlan);
  return (
    <Card className="border-[var(--color-accent)]/30">
      <CardHeader>
        <div className="flex items-center gap-2">
          <IconBox variant="accent" size="sm">
            P
          </IconBox>
          <CardTitle className="text-base">{plan.title}</CardTitle>
        </div>
      </CardHeader>

      <CardContent>
        <ol className="space-y-1 mb-3">
          {plan.steps.map((step) => (
            <li key={step.index} className="flex items-start gap-2 text-sm">
              <span className="text-[var(--color-accent)] font-medium mt-0.5 shrink-0">
                {step.index}.
              </span>
              <span className="text-[var(--color-fg-muted)]">
                {step.description}
                {step.file && (
                  <code className="ml-1 text-xs bg-[var(--color-muted)] px-1 py-0.5 rounded">
                    {step.file}
                  </code>
                )}
              </span>
            </li>
          ))}
        </ol>

        {plan.affectedFiles.length > 0 && (
          <div className="flex flex-wrap gap-1 mb-4">
            {plan.affectedFiles.map((f) => (
              <Badge key={f} variant="default" size="sm" shape="rect">
                {f}
              </Badge>
            ))}
          </div>
        )}

        <div className="flex gap-2">
          <Button variant="success" size="sm" onClick={onApprove}>
            批准
          </Button>
          <Button variant="outline" size="sm" onClick={() => onModify(plan.rawMarkdown)}>
            修改
          </Button>
          <Button variant="ghost" size="sm" onClick={onReject}>
            拒绝
          </Button>
          <Button variant="ghost" size="sm" onClick={onRegenerate}>
            重新生成
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
