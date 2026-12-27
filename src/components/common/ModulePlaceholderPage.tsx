import * as React from 'react';
import {Link} from '@tanstack/react-router';
import {ArrowRight} from 'lucide-react';
import {PageContainer} from '@/components/common/PageContainer';
import {PageHeader} from '@/components/common/PageHeader';
import {Card} from '@/components/ui/card';
import {EmptyState} from '@/components/feedback/EmptyState';
import {Button} from '@/components/ui/button';

export interface ModulePlaceholderPageProps {
  readonly title: string;
  readonly description: string;
  readonly icon: React.ComponentType<{className?: string; strokeWidth?: number}>;
  readonly plannedStage: string;
}

export function ModulePlaceholderPage({
  title,
  description,
  icon,
  plannedStage,
}: ModulePlaceholderPageProps) {
  return (
    <PageContainer maxWidth="settings">
      <PageHeader title={title} />
      <Card>
        <EmptyState
          icon={icon}
          title={`${title} — מתוכנן ל${plannedStage}`}
          description={description}
          action={
            <Button asChild variant="secondary" size="sm">
              <Link to="/">
                <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
                <span>חזרה לדף הבית</span>
              </Link>
            </Button>
          }
        />
      </Card>
    </PageContainer>
  );
}
