import * as React from 'react';
import {Check, ChevronsUpDown, Search} from 'lucide-react';
import {cn} from '@/lib/utils';
import {Popover, PopoverContent, PopoverTrigger} from './popover';

export interface ComboboxOption {
  readonly value: string;
  readonly label: string;
  readonly meta?: string;
}

export interface ComboboxProps {
  readonly options: readonly ComboboxOption[];
  readonly value: string;
  readonly onValueChange: (value: string) => void;
  readonly placeholder?: string;
  readonly searchPlaceholder?: string;
  readonly emptyMessage?: string;
  readonly disabled?: boolean;
  readonly invalid?: boolean;
  readonly id?: string;
  readonly className?: string;
}

export function Combobox({
  options,
  value,
  onValueChange,
  placeholder = 'בחירה...',
  searchPlaceholder = 'חיפוש...',
  emptyMessage = 'לא נמצאו תוצאות תואמות',
  disabled = false,
  invalid = false,
  id,
  className,
}: ComboboxProps) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState('');
  const listboxId = React.useId();

  const selected = React.useMemo(
    () => options.find((opt) => opt.value === value),
    [options, value],
  );

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        opt.value.toLowerCase().includes(q) ||
        (opt.meta ?? '').toLowerCase().includes(q),
    );
  }, [options, query]);

  return (
    <Popover
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (!nextOpen) setQuery('');
      }}
    >
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- APG searchable combobox with custom rich options (icons/meta); native <select>/<datalist> cannot render it.
          role="combobox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-invalid={invalid || undefined}
          disabled={disabled}
          className={cn(
            'mech-field flex w-full min-h-[var(--control-h-md)] items-center justify-between gap-2 px-3 py-1.5 text-[length:var(--fs-input)] text-start cursor-pointer disabled:cursor-not-allowed disabled:opacity-55',
            className,
          )}
        >
          <span className={cn('truncate', !selected && 'text-muted-foreground')}>
            {selected ? selected.label : placeholder}
          </span>
          <ChevronsUpDown className="h-4 w-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start">
        <div className="flex items-center gap-2 border-b border-border px-2.5 py-2">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="w-full bg-transparent text-[length:var(--fs-input)] text-foreground outline-none placeholder:text-muted-foreground"
          />
        </div>
        <div
          id={listboxId}
          className="max-h-60 overflow-y-auto p-1"
          // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- APG searchable listbox supporting multi-line metadata options.
          role="listbox"
        >
          {filtered.length === 0 ? (
            <div className="px-3 py-4 text-center text-[length:var(--fs-secondary)] text-muted-foreground">
              {emptyMessage}
            </div>
          ) : (
            filtered.map((opt) => {
              const isSelected = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- APG listbox option button containing label, BiDi meta code and check icon.
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    onValueChange(opt.value);
                    setOpen(false);
                    setQuery('');
                  }}
                  className={cn(
                    'flex w-full items-center justify-between gap-2 rounded-[var(--radius-nav)] px-2.5 py-2 text-start text-[length:var(--fs-table)] transition-colors cursor-pointer',
                    isSelected
                      ? 'bg-accent text-accent-foreground font-medium'
                      : 'hover:bg-secondary/70 text-popover-foreground',
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate">{opt.label}</div>
                    {opt.meta ? (
                      <div className="mech-code truncate text-[length:var(--fs-badge)] text-muted-foreground">
                        {opt.meta}
                      </div>
                    ) : null}
                  </div>
                  {isSelected ? (
                    <Check className="h-4 w-4 shrink-0 text-[var(--interactive-fg)]" strokeWidth={2} />
                  ) : null}
                </button>
              );
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
