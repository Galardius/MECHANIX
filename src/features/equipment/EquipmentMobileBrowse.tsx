import * as React from 'react';
import {
  Building2,
  ChevronLeft,
  ChevronRight,
  FolderKanban,
  Layers,
  ShieldCheck,
  UtensilsCrossed,
  Wrench,
} from 'lucide-react';
import type {EquipmentRecord} from '@shared/types/domain';
import {
  EquipmentStatusBadge,
  ExternalVendorBadge,
  FrequencyBadge,
  TechCode,
} from '@/components/common/StatusIndicators';
import {Button} from '@/components/ui/button';
import {EmptyState} from '@/components/feedback/EmptyState';

export interface EquipmentMobileBrowseProps {
  readonly equipment: readonly EquipmentRecord[];
  readonly onSelectEquipment: (record: EquipmentRecord) => void;
}

function getCategoryIcon(category: string) {
  if (category.includes('עיקור') || category.includes('חיטוי') || category.includes('אוטוקלב')) {
    return ShieldCheck;
  }
  if (category.includes('מטבח') || category.includes('מזון')) {
    return UtensilsCrossed;
  }
  if (category.includes('תשתיות') || category.includes('מעלית') || category.includes('מיזוג')) {
    return Building2;
  }
  return Wrench;
}

export function EquipmentMobileBrowse({
  equipment,
  onSelectEquipment,
}: EquipmentMobileBrowseProps) {
  const [selectedCategory, setSelectedCategory] = React.useState<string | null>(null);
  const [selectedFamily, setSelectedFamily] = React.useState<string | null>(null);

  const categoryGroups = React.useMemo(() => {
    const map = new Map<string, {count: number; units: number; families: Set<string>}>();
    for (const eq of equipment) {
      const prev = map.get(eq.category) ?? {count: 0, units: 0, families: new Set<string>()};
      prev.count += 1;
      prev.units += eq.quantity;
      prev.families.add(eq.family);
      map.set(eq.category, prev);
    }
    return Array.from(map.entries())
      .map(([name, info]) => ({
        name,
        count: info.count,
        units: info.units,
        familyCount: info.families.size,
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'he'));
  }, [equipment]);

  const familyGroups = React.useMemo(() => {
    if (!selectedCategory) return [];
    const map = new Map<string, {count: number; units: number; departments: Set<string>}>();
    for (const eq of equipment) {
      if (eq.category !== selectedCategory) continue;
      const prev = map.get(eq.family) ?? {count: 0, units: 0, departments: new Set<string>()};
      prev.count += 1;
      prev.units += eq.quantity;
      prev.departments.add(eq.location.department);
      map.set(eq.family, prev);
    }
    return Array.from(map.entries())
      .map(([name, info]) => ({
        name,
        count: info.count,
        units: info.units,
        departmentCount: info.departments.size,
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'he'));
  }, [equipment, selectedCategory]);

  const leafItems = React.useMemo(() => {
    if (!selectedCategory || !selectedFamily) return [];
    return equipment
      .filter((eq) => eq.category === selectedCategory && eq.family === selectedFamily)
      .sort((a, b) => a.location.department.localeCompare(b.location.department, 'he'));
  }, [equipment, selectedCategory, selectedFamily]);

  if (equipment.length === 0) {
    return (
      <div className="mech-card p-6">
        <EmptyState
          compact
          icon={FolderKanban}
          title="אין ציוד להצגה"
          description="נסו לאפס את המסננים כדי לדפדף בקטגוריות."
        />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Breadcrumb + Back Navigation */}
      {(selectedCategory || selectedFamily) ? (
        <div className="flex flex-wrap items-center gap-2 rounded-[var(--radius-btn-sm)] border border-border bg-secondary/35 px-3 py-2 text-[length:var(--fs-badge)]">
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={() => {
              if (selectedFamily) {
                setSelectedFamily(null);
              } else {
                setSelectedCategory(null);
              }
            }}
          >
            <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
            <span>חזרה</span>
          </Button>
          <span aria-hidden="true" className="text-muted-foreground">
            /
          </span>
          <button
            type="button"
            onClick={() => {
              setSelectedCategory(null);
              setSelectedFamily(null);
            }}
            className="cursor-pointer font-medium text-muted-foreground hover:text-foreground"
          >
            קטגוריות
          </button>
          {selectedCategory ? (
            <>
              <span aria-hidden="true" className="text-muted-foreground">
                /
              </span>
              <button
                type="button"
                onClick={() => setSelectedFamily(null)}
                className={
                  selectedFamily
                    ? 'cursor-pointer font-medium text-muted-foreground hover:text-foreground'
                    : 'font-semibold text-foreground'
                }
              >
                {selectedCategory}
              </button>
            </>
          ) : null}
          {selectedFamily ? (
            <>
              <span aria-hidden="true" className="text-muted-foreground">
                /
              </span>
              <span className="font-semibold text-foreground">{selectedFamily}</span>
            </>
          ) : null}
        </div>
      ) : null}

      {/* Level 1: Category Grid */}
      {!selectedCategory ? (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
          {categoryGroups.map((cat) => {
            const Icon = getCategoryIcon(cat.name);
            return (
              <button
                key={cat.name}
                type="button"
                onClick={() => setSelectedCategory(cat.name)}
                className="mech-card flex min-h-[104px] cursor-pointer flex-col justify-between p-3.5 text-start transition-colors hover:border-[var(--interactive-fg)]/45 active:bg-secondary/40"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex h-9 w-9 items-center justify-center rounded-[var(--radius-btn-sm)] border border-border bg-secondary/65 text-[var(--interactive-fg)]">
                    <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  </div>
                  <ChevronLeft className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} />
                </div>
                <div className="mt-3 space-y-0.5">
                  <div className="text-[length:var(--fs-table)] font-semibold leading-tight text-foreground">
                    {cat.name}
                  </div>
                  <div className="text-[length:var(--fs-badge)] text-muted-foreground tabular-nums">
                    {cat.familyCount} תתי־קבוצות · {cat.units} יחידות
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      ) : null}

      {/* Level 2: Families / Sub-groups Grid */}
      {selectedCategory && !selectedFamily ? (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {familyGroups.map((fam) => (
            <button
              key={fam.name}
              type="button"
              onClick={() => setSelectedFamily(fam.name)}
              className="mech-card flex min-h-[88px] cursor-pointer flex-col justify-between p-3.5 text-start transition-colors hover:border-[var(--interactive-fg)]/45 active:bg-secondary/40"
            >
              <div className="flex items-start justify-between gap-2">
                <Layers
                  className="h-4 w-4 text-[var(--interactive-fg)]"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <ChevronLeft className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} />
              </div>
              <div className="mt-2 space-y-0.5">
                <div className="text-[length:var(--fs-table)] font-semibold leading-tight text-foreground">
                  {fam.name}
                </div>
                <div className="text-[length:var(--fs-badge)] text-muted-foreground tabular-nums">
                  {fam.departmentCount} מחלקות · {fam.units} יחידות
                </div>
              </div>
            </button>
          ))}
        </div>
      ) : null}

      {/* Level 3: Equipment Cards in Selected Family */}
      {selectedCategory && selectedFamily ? (
        <div className="space-y-2">
          {leafItems.map((item) => (
            <button
              key={item.eqId}
              type="button"
              onClick={() => onSelectEquipment(item)}
              className="mech-card flex min-h-[68px] w-full cursor-pointer items-center justify-between gap-3 p-3.5 text-start transition-colors hover:border-[var(--interactive-fg)]/45 active:bg-secondary/40"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[length:var(--fs-table)] font-semibold text-foreground">
                    {item.name}
                  </span>
                  <TechCode className="text-[length:var(--fs-badge)] text-[var(--interactive-fg)]">
                    {item.eqId}
                  </TechCode>
                </div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[length:var(--fs-badge)] text-muted-foreground">
                  <span>{item.location.department}</span>
                  <span aria-hidden="true">·</span>
                  <span>{item.location.building}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">כמות: {item.quantity}</span>
                </div>
                {item.scheduleSummary ? (
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <FrequencyBadge frequency={item.scheduleSummary.frequency} />
                    {item.scheduleSummary.isExternalVendor ? <ExternalVendorBadge /> : null}
                  </div>
                ) : null}
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1.5">
                <EquipmentStatusBadge status={item.status} />
                <ChevronLeft className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} />
              </div>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
