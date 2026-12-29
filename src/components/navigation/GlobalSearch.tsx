import * as React from 'react';
import {useNavigate} from '@tanstack/react-router';
import {BookOpen, Cpu, FileText, Search, Users, X} from 'lucide-react';
import {cn} from '@/lib/utils';
import {useGlobalSearch} from '@/hooks/useDemoData';
import {EquipmentStatusBadge, TechCode} from '@/components/common/StatusIndicators';

interface FlatSearchOption {
  readonly id: string;
  readonly group: 'equipment' | 'knowledge' | 'documents' | 'contacts';
  readonly label: string;
  readonly sublabel?: string;
  readonly code?: string;
  readonly to: string;
  readonly search?: Record<string, string>;
}

export function GlobalSearch({
  className,
  onActiveStateChange,
  focusInput = false,
  onRequestClose,
}: {
  readonly className?: string;
  readonly onActiveStateChange?: (active: boolean) => void;
  readonly focusInput?: boolean;
  readonly onRequestClose?: () => void;
}) {
  const navigate = useNavigate();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const containerRef = React.useRef<HTMLDivElement>(null);

  const [query, setQuery] = React.useState('');
  const [debouncedQuery, setDebouncedQuery] = React.useState('');
  const [isOpen, setIsOpen] = React.useState(false);
  const [isFocused, setIsFocused] = React.useState(false);
  const [activeIndex, setActiveIndex] = React.useState(-1);

  const trimmed = query.trim();

  React.useEffect(() => {
    if (trimmed.length === 0) return;
    const timer = window.setTimeout(() => {
      setDebouncedQuery(trimmed);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [trimmed]);

  React.useEffect(() => {
    if (focusInput) {
      inputRef.current?.focus();
    }
  }, [focusInput]);

  const effectiveQuery = trimmed.length === 0 ? '' : debouncedQuery;
  const {data, isFetching} = useGlobalSearch(effectiveQuery);

  // Ctrl+K / Cmd+K shortcut
  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Close when clicking outside
  React.useEffect(() => {
    const onPointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, []);

  // Never keep results open after clearing the input
  const showPanel = isOpen && trimmed.length > 0;

  const flatOptions = React.useMemo<readonly FlatSearchOption[]>(() => {
    if (!data) return [];
    const options: FlatSearchOption[] = [];
    for (const eq of data.equipment) {
      options.push({
        id: `eq-${eq.eqId}`,
        group: 'equipment',
        label: eq.name,
        sublabel: `${eq.location.department} · ${eq.location.building}`,
        code: eq.eqId,
        to: `/equipment/${eq.eqId}`,
      });
    }
    for (const doc of data.knowledge) {
      const partsDisplay = doc.parts ?? doc.partsNote;
      options.push({
        id: `doc-${doc.docId}`,
        group: 'knowledge',
        label: doc.title,
        sublabel: partsDisplay ? `חלקים: ${partsDisplay}` : doc.relatedModel,
        code: doc.errorCode ? `${doc.code} · ${doc.errorCode}` : doc.code,
        to: '/knowledge',
        search: {docId: doc.docId},
      });
    }
    for (const doc of data.documents ?? []) {
      options.push({
        id: `tdoc-${doc.docId}`,
        group: 'documents',
        label: doc.title,
        sublabel: doc.supplierName ?? doc.referenceCode ?? doc.version,
        code: doc.referenceCode ?? doc.docId,
        to: '/documents',
        search: {docId: doc.docId},
      });
    }
    for (const c of data.contacts) {
      options.push({
        id: `cnt-${c.contactId}`,
        group: 'contacts',
        label: c.name,
        sublabel: c.phone ? `${c.departmentOrVendor} · ${c.phone}` : c.departmentOrVendor,
        to: '/contacts',
        search: {
          contactId: c.contactId,
          tab: c.kind === 'department' ? 'departments' : 'vendors',
        },
      });
    }
    return options;
  }, [data]);

  const handleClear = () => {
    setQuery('');
    setIsOpen(false);
    setActiveIndex(-1);
    inputRef.current?.focus();
  };

  const handleSelectOption = (option: FlatSearchOption) => {
    setIsOpen(false);
    setQuery('');
    setDebouncedQuery('');
    setActiveIndex(-1);
    onRequestClose?.();
    void navigate({to: option.to, search: option.search});
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      setIsOpen(false);
      setActiveIndex(-1);
      onRequestClose?.();
      return;
    }

    if (!showPanel || flatOptions.length === 0) {
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % flatOptions.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? flatOptions.length - 1 : prev - 1));
    } else if (event.key === 'Enter' && activeIndex >= 0 && activeIndex < flatOptions.length) {
      event.preventDefault();
      handleSelectOption(flatOptions[activeIndex]);
    }
  };

  React.useEffect(() => {
    onActiveStateChange?.(isFocused || trimmed.length > 0 || showPanel);
  }, [isFocused, trimmed, showPanel, onActiveStateChange]);

  const equipmentCount = data?.equipment.length ?? 0;
  const knowledgeCount = data?.knowledge.length ?? 0;
  const documentsCount = data?.documents?.length ?? 0;
  const contactsCount = data?.contacts.length ?? 0;
  const totalCount = equipmentCount + knowledgeCount + documentsCount + contactsCount;

  const activeOptionId =
    showPanel && activeIndex >= 0 && activeIndex < flatOptions.length
      ? `global-search-opt-${flatOptions[activeIndex].id}`
      : undefined;

  return (
    <div
      ref={containerRef}
      dir="rtl"
      className={cn(
        'relative w-full transition-[max-width] duration-[var(--duration-default)] ease-[var(--ease-out)] lg:max-w-[16rem] lg:focus-within:max-w-[21rem]',
        className,
      )}
    >
      <div className="relative flex items-center">
        <Search
          className="pointer-events-none absolute start-3.5 h-3.5 w-3.5 text-muted-foreground/65 transition-colors"
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <input
          ref={inputRef}
          type="search"
          role="combobox"
          aria-expanded={showPanel}
          aria-controls="global-search-results"
          aria-activedescendant={activeOptionId}
          aria-autocomplete="list"
          aria-label="חיפוש גלובלי"
          value={query}
          onChange={(e) => {
            const val = e.target.value;
            setQuery(val);
            setActiveIndex(-1);
            setIsOpen(val.trim().length > 0);
          }}
          onFocus={() => {
            setIsFocused(true);
            if (trimmed.length > 0) setIsOpen(true);
          }}
          onBlur={() => {
            setIsFocused(false);
          }}
          onKeyDown={handleKeyDown}
          placeholder="חיפוש..."
          className="h-9 w-full rounded-full border border-border/85 bg-card/75 ps-9 pe-8 text-[13px] text-foreground shadow-[var(--shadow-xs)] backdrop-blur-md transition-[background-color,border-color,box-shadow] duration-[var(--duration-fast)] placeholder:text-muted-foreground/60 hover:border-input hover:bg-card/90 focus:border-ring focus:bg-card focus:outline-none focus:shadow-[0_0_0_3px_var(--ring-alpha)] [&::-webkit-search-cancel-button]:hidden"
        />
        {query.length > 0 ? (
          <div className="absolute end-1.5 flex items-center">
            <button
              type="button"
              onClick={handleClear}
              aria-label="ניקוי חיפוש"
              className="inline-flex h-6 w-6 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground cursor-pointer"
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
          </div>
        ) : null}
      </div>

      {/* Compact results panel anchored cleanly below the pill */}
      {showPanel ? (
        <div
          id="global-search-results"
          // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- APG global search listbox with grouped rich items, icons, badges and BiDi codes.
          role="listbox"
          aria-label="תוצאות חיפוש"
          className="mech-animate-panel mech-scroll-region absolute start-0 top-[calc(100%+8px)] z-[var(--z-dropdown)] max-h-[26rem] w-full overflow-y-auto rounded-[var(--radius-card)] border border-border bg-popover p-1.5 text-popover-foreground shadow-[var(--shadow-popover)] lg:min-w-[23rem]"
        >
          {(isFetching || debouncedQuery !== trimmed) && !data ? (
            <div className="px-3 py-5 text-center text-[length:var(--fs-secondary)] text-muted-foreground">
              מחפש...
            </div>
          ) : totalCount === 0 ? (
            <div className="px-3 py-6 text-center">
              <p className="text-[length:var(--fs-table)] font-medium text-foreground">
                לא נמצאו תוצאות עבור &ldquo;{trimmed}&rdquo;
              </p>
              <p className="mech-secondary mt-1 text-muted-foreground">
                בדקו את קוד הציוד, המספר הסידורי או מילת המפתח.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {equipmentCount > 0 ? (
                <div className="py-1 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between px-2.5 py-1 text-[length:var(--fs-badge)] font-semibold text-muted-foreground">
                    <span>ציוד ומכונות ({equipmentCount})</span>
                    {equipmentCount > 1 ? <span>יש לבחור פריט במפורש</span> : null}
                  </div>
                  <div className="space-y-0.5">
                    {data?.equipment.map((eq) => {
                      const idx = flatOptions.findIndex((o) => o.id === `eq-${eq.eqId}`);
                      const isActive = idx === activeIndex;
                      return (
                        <button
                          key={eq.eqId}
                          id={`global-search-opt-eq-${eq.eqId}`}
                          type="button"
                          // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- APG search option with icon, BiDi code and status badge.
                          role="option"
                          aria-selected={isActive}
                          onClick={() => handleSelectOption(flatOptions[idx])}
                          className={cn(
                            'flex w-full items-center justify-between gap-2 rounded-[var(--radius-nav)] px-2.5 py-2 text-start transition-colors cursor-pointer',
                            isActive ? 'bg-accent text-accent-foreground' : 'hover:bg-secondary/75',
                          )}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <Cpu
                              className={cn(
                                'h-4 w-4 shrink-0',
                                isActive ? 'text-accent-foreground' : 'text-muted-foreground',
                              )}
                              strokeWidth={1.75}
                              aria-hidden="true"
                            />
                            <div className="min-w-0">
                              <div className="truncate text-[length:var(--fs-table)] font-medium text-foreground">
                                {eq.name}
                              </div>
                              <div className="flex items-center gap-2 text-[length:var(--fs-badge)] text-muted-foreground">
                                <TechCode>{eq.eqId}</TechCode>
                                {eq.serialNumber ? (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <TechCode>{eq.serialNumber}</TechCode>
                                  </>
                                ) : null}
                                <span aria-hidden="true">·</span>
                                <span className="truncate">{eq.location.department}</span>
                              </div>
                            </div>
                          </div>
                          <EquipmentStatusBadge status={eq.status} className="shrink-0" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {knowledgeCount > 0 ? (
                <div className="py-1 first:pt-0 last:pb-0">
                  <div className="px-2.5 py-1 text-[length:var(--fs-badge)] font-semibold text-muted-foreground">
                    מאגר ידע ותקלות ({knowledgeCount})
                  </div>
                  <div className="space-y-0.5">
                    {data?.knowledge.map((doc) => {
                      const idx = flatOptions.findIndex((o) => o.id === `doc-${doc.docId}`);
                      const isActive = idx === activeIndex;
                      return (
                        <button
                          key={doc.docId}
                          id={`global-search-opt-doc-${doc.docId}`}
                          type="button"
                          // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- APG search option with icon, BiDi code and status badge.
                          role="option"
                          aria-selected={isActive}
                          onClick={() => handleSelectOption(flatOptions[idx])}
                          className={cn(
                            'flex w-full items-center gap-2.5 rounded-[var(--radius-nav)] px-2.5 py-2 text-start transition-colors cursor-pointer',
                            isActive ? 'bg-accent text-accent-foreground' : 'hover:bg-secondary/75',
                          )}
                        >
                          <BookOpen
                            className={cn(
                              'h-4 w-4 shrink-0',
                              isActive ? 'text-accent-foreground' : 'text-muted-foreground',
                            )}
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[length:var(--fs-table)] font-medium text-foreground">
                              {doc.title}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-[length:var(--fs-badge)] text-muted-foreground">
                              <TechCode>{doc.code}</TechCode>
                              {doc.errorCode ? (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <TechCode>{doc.errorCode}</TechCode>
                                </>
                              ) : null}
                              {(doc.parts ?? doc.partsNote) ? (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="truncate">
                                    חלקים: {doc.parts ?? doc.partsNote}
                                  </span>
                                </>
                              ) : null}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {documentsCount > 0 ? (
                <div className="py-1 first:pt-0 last:pb-0">
                  <div className="px-2.5 py-1 text-[length:var(--fs-badge)] font-semibold text-muted-foreground">
                    מסמכים טכניים ({documentsCount})
                  </div>
                  <div className="space-y-0.5">
                    {data?.documents?.map((doc) => {
                      const idx = flatOptions.findIndex((o) => o.id === `tdoc-${doc.docId}`);
                      const isActive = idx === activeIndex;
                      return (
                        <button
                          key={doc.docId}
                          id={`global-search-opt-tdoc-${doc.docId}`}
                          type="button"
                          // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- APG search option with icon and BiDi code.
                          role="option"
                          aria-selected={isActive}
                          onClick={() => handleSelectOption(flatOptions[idx])}
                          className={cn(
                            'flex w-full items-center gap-2.5 rounded-[var(--radius-nav)] px-2.5 py-2 text-start transition-colors cursor-pointer',
                            isActive ? 'bg-accent text-accent-foreground' : 'hover:bg-secondary/75',
                          )}
                        >
                          <FileText
                            className={cn(
                              'h-4 w-4 shrink-0',
                              isActive ? 'text-accent-foreground' : 'text-muted-foreground',
                            )}
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[length:var(--fs-table)] font-medium text-foreground">
                              {doc.title}
                            </div>
                            <div className="flex items-center gap-2 text-[length:var(--fs-badge)] text-muted-foreground">
                              <TechCode>{doc.referenceCode ?? doc.docId}</TechCode>
                              <span aria-hidden="true">·</span>
                              <span>מהדורה {doc.version}</span>
                              {doc.supplierName ? (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="truncate">{doc.supplierName}</span>
                                </>
                              ) : null}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {contactsCount > 0 ? (
                <div className="py-1 first:pt-0 last:pb-0">
                  <div className="px-2.5 py-1 text-[length:var(--fs-badge)] font-semibold text-muted-foreground">
                    אנשי קשר ({contactsCount})
                  </div>
                  <div className="space-y-0.5">
                    {data?.contacts.map((contact) => {
                      const idx = flatOptions.findIndex((o) => o.id === `cnt-${contact.contactId}`);
                      const isActive = idx === activeIndex;
                      return (
                        <button
                          key={contact.contactId}
                          id={`global-search-opt-cnt-${contact.contactId}`}
                          type="button"
                          // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- APG search option with icon, BiDi code and status badge.
                          role="option"
                          aria-selected={isActive}
                          onClick={() => handleSelectOption(flatOptions[idx])}
                          className={cn(
                            'flex w-full items-center gap-2.5 rounded-[var(--radius-nav)] px-2.5 py-2 text-start transition-colors cursor-pointer',
                            isActive ? 'bg-accent text-accent-foreground' : 'hover:bg-secondary/75',
                          )}
                        >
                          <Users
                            className={cn(
                              'h-4 w-4 shrink-0',
                              isActive ? 'text-accent-foreground' : 'text-muted-foreground',
                            )}
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[length:var(--fs-table)] font-medium text-foreground">
                              {contact.name}
                            </div>
                            <div className="flex items-center gap-2 text-[length:var(--fs-badge)] text-muted-foreground">
                              <span className="truncate">{contact.departmentOrVendor}</span>
                              <span aria-hidden="true">·</span>
                              <TechCode>{contact.phone}</TechCode>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
