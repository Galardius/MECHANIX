import * as React from 'react';
import {Archive, ClipboardCheck, Pencil} from 'lucide-react';
import {FREQUENCY_LABELS} from '@shared/constants/labels';
import type {InspectionTemplate} from '@shared/types/domain';
import {TechCode} from '@/components/common/StatusIndicators';
import {Button} from '@/components/ui/button';
import {Badge} from '@/components/ui/badge';
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card';

export interface InspectionTemplatesTabProps {
  readonly templates: readonly InspectionTemplate[];
  readonly allTemplates: readonly InspectionTemplate[];
  readonly freqFilter?: 'monthly' | 'quarterly' | 'annual';
  readonly isAdmin: boolean;
  readonly onUseTemplate: (templateId: string) => void;
  readonly onEditTemplate: (tpl: InspectionTemplate) => void;
  readonly onToggleArchive: (tpl: InspectionTemplate) => void;
}

export function InspectionTemplatesTab({
  templates,
  allTemplates,
  freqFilter,
  isAdmin,
  onUseTemplate,
  onEditTemplate,
  onToggleArchive,
}: InspectionTemplatesTabProps) {
  const [showArchivedTemplates, setShowArchivedTemplates] = React.useState(false);

  const displayedTemplates = React.useMemo(() => {
    const base = showArchivedTemplates ? allTemplates : templates;
    if (!freqFilter) return base;
    const freqLabel = FREQUENCY_LABELS[freqFilter];
    return base.filter((tpl) => {
      const hay = `${tpl.title} ${tpl.templateId} ${tpl.equipmentFamily}`;
      return hay.includes(freqLabel);
    });
  }, [showArchivedTemplates, allTemplates, templates, freqFilter]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="inline-flex cursor-pointer items-center gap-2 text-[length:var(--fs-secondary)] text-muted-foreground">
          <input
            type="checkbox"
            className="h-4 w-4 accent-[var(--primary)]"
            checked={showArchivedTemplates}
            onChange={(e) => setShowArchivedTemplates(e.target.checked)}
          />
          <span>הצגת תבניות בארכיון ({allTemplates.filter((t) => t.isArchived).length})</span>
        </label>
        {!isAdmin ? (
          <Badge variant="neutral">ניהול תבניות מורשה למנהל מערכת בלבד</Badge>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {displayedTemplates.map((tpl) => (
          <Card key={tpl.templateId} className={tpl.isArchived ? 'opacity-75' : undefined}>
            <CardHeader className="border-b border-border pb-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <TechCode className="text-[length:var(--fs-badge)]">{tpl.templateId}</TechCode>
                    <Badge variant="outline">מהדורה {tpl.version ?? 1}</Badge>
                    {tpl.isArchived ? <Badge variant="archived">בארכיון</Badge> : null}
                  </div>
                  <CardTitle className="text-[length:var(--fs-table)]">{tpl.title}</CardTitle>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 pt-3 text-[length:var(--fs-badge)]">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant="neutral">
                  {tpl.model === 'single_equipment' ? 'ציוד יחיד' : 'סבב קבוצה'}
                </Badge>
                {tpl.equipmentFamily ? (
                  <Badge variant="info">משפחה: {tpl.equipmentFamily}</Badge>
                ) : null}
                <Badge variant="outline">{tpl.items.length} סעיפים</Badge>
                <Badge variant="outline">{tpl.mandatoryItemIndices.length} חובה</Badge>
                {tpl.criticalItemIndices.length > 0 ? (
                  <Badge variant="warning">{tpl.criticalItemIndices.length} קריטיים</Badge>
                ) : null}
              </div>
              <div className="text-muted-foreground">
                {tpl.requireNaJustification
                  ? 'נדרש נימוק בעת סימון לא רלוונטי (NA).'
                  : 'נימוק ל־NA אופציונלי בתבנית זו.'}
              </div>
              <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1">
                {!tpl.isArchived ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="xs"
                    onClick={() => onUseTemplate(tpl.templateId)}
                  >
                    <ClipboardCheck className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>שימוש לביקורת</span>
                  </Button>
                ) : null}
                {isAdmin ? (
                  <>
                    <Button
                      type="button"
                      variant="secondary"
                      size="xs"
                      onClick={() => onEditTemplate(tpl)}
                    >
                      <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                      <span>עריכה</span>
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={() => onToggleArchive(tpl)}
                    >
                      <Archive className="h-3.5 w-3.5" strokeWidth={1.75} />
                      <span>{tpl.isArchived ? 'שחזור' : 'ארכיון'}</span>
                    </Button>
                  </>
                ) : null}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
