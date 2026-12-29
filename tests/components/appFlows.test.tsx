import {describe, expect, it} from 'vitest';
import {render, screen, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {RouterProvider, createMemoryHistory, createRouter} from '@tanstack/react-router';
import {AppProviders, createAppQueryClient} from '@/app/providers/AppProviders';
import {router as baseRouter} from '@/routes/router';
import {demoInspectionDraftRepository} from '@/services/demoInspectionDraftRepository';

function renderAtRoute(initialPath: string) {
  const history = createMemoryHistory({initialEntries: [initialPath]});
  const testRouter = createRouter({
    routeTree: baseRouter.routeTree,
    history,
  });
  const queryClient = createAppQueryClient();

  const view = render(
    <AppProviders queryClient={queryClient}>
      <RouterProvider router={testRouter} />
    </AppProviders>,
  );
  return {...view, history};
}

describe('MECHANIX core interactive flows', () => {
  it('renders Dashboard with quick actions and switches task time ranges', async () => {
    const user = userEvent.setup();
    renderAtRoute('/');

    expect(await screen.findByRole('heading', {name: 'דף הבית'})).toBeInTheDocument();
    expect(screen.getAllByRole('button', {name: /סריקת ציוד/}).length).toBeGreaterThan(0);

    const todayTab = screen.getByRole('tab', {name: 'היום'});
    expect(todayTab).toHaveAttribute('aria-selected', 'true');

    const yearTab = screen.getByRole('tab', {name: 'השנה'});
    await user.click(yearTab);
    expect(yearTab).toHaveAttribute('aria-selected', 'true');
  });

  it('filters equipment, opens details drawer, and clears filters cleanly', async () => {
    const user = userEvent.setup();
    renderAtRoute('/equipment');

    expect(await screen.findByRole('heading', {name: 'ציוד ומכונות'})).toBeInTheDocument();
    expect((await screen.findAllByText('אוטוקלב גיבוי חדר ניתוח')).length).toBeGreaterThan(0);

    const filterInput = screen.getByLabelText('סינון רשימת ציוד');
    await user.type(filterInput, 'ELV-MAIN');

    await waitFor(() => {
      expect(screen.getAllByText('מעלית ראשית').length).toBeGreaterThan(0);
      expect(screen.queryByText('אוטוקלב גיבוי חדר ניתוח')).not.toBeInTheDocument();
    });

    // Click details button to open drawer
    const detailsButtons = screen.getAllByRole('button', {name: /פרטים עבור מעלית ראשית/i});
    await user.click(detailsButtons[0]);

    expect(await screen.findByText('פרטי זיהוי ומיקום')).toBeInTheDocument();
    expect(screen.getByRole('link', {name: /פתיחת כרטיס מלא/})).toBeInTheDocument();
  });

  it('closes global search panel immediately when input is cleared or Escape is pressed', async () => {
    const user = userEvent.setup();
    renderAtRoute('/');

    const searchInput = await screen.findByLabelText('חיפוש גלובלי');
    await user.type(searchInput, 'AC-OR-01');

    expect(await screen.findByRole('listbox', {name: 'תוצאות חיפוש'})).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox', {name: 'תוצאות חיפוש'})).not.toBeInTheDocument();

    await user.type(searchInput, ' ');
    await user.clear(searchInput);
    expect(screen.queryByRole('listbox', {name: 'תוצאות חיפוש'})).not.toBeInTheDocument();
  });

  it('enforces explicit signature and domain rules on the inspection preview form', async () => {
    window.localStorage.clear();
    const user = userEvent.setup();
    renderAtRoute('/inspections?eqId=AC-OR-01');

    expect(await screen.findByRole('heading', {name: /ביקורות/})).toBeInTheDocument();

    // Signature field MUST start empty and unsigned even though technician name is prepopulated
    const signatureInput = screen.getByLabelText(/שם מלא לחתימת הדגמה/);
    expect(signatureInput).toHaveValue('');
    expect(screen.getByTestId('signature-preview-status')).toHaveTextContent('טרם נחתם');
    expect(screen.queryByText('חתום ומתויק')).not.toBeInTheDocument();

    const submitBtn = screen.getByRole('button', {name: /חתימה והשלמת תצוגה/});
    expect(submitBtn).toBeDisabled();

    // Mark first mandatory item as pass, second mandatory item as fail
    const groups = await screen.findAllByRole('radiogroup');
    await user.click(groups[0].querySelectorAll('[role="radio"]')[0]); // pass
    await user.click(groups[1].querySelectorAll('[role="radio"]')[1]); // fail

    await waitFor(() => {
      expect(submitBtn).toBeEnabled();
    });

    expect(screen.getByText(/תוצאה צפויה: בוצעה עם ליקויים/)).toBeInTheDocument();

    // Submitting without explicit signature must NOT sign
    await user.click(submitBtn);
    expect(await screen.findByText(/נדרשת חתימה מפורשת/)).toBeInTheDocument();
    expect(screen.queryByText('חתום ומתויק')).not.toBeInTheDocument();

    // Enter explicit signature and confirm
    await user.type(signatureInput, 'בודק מוסמך הדגמה');
    expect(screen.getByTestId('signature-preview-status')).toHaveTextContent('טרם נחתם');

    await user.click(submitBtn);
    expect(screen.queryByText(/נדרשת חתימה מפורשת/)).not.toBeInTheDocument();
    expect(screen.queryByText('החתימה הקודמת בוטלה עקב שינוי בטופס')).not.toBeInTheDocument();
    expect(await screen.findByText('תצוגה מקדימה של עותק חתום (הדגמה בלבד)')).toBeInTheDocument();
    expect(screen.getByText('חתום ומתויק')).toBeInTheDocument();
    expect(screen.getByText('בוצעה עם ליקויים')).toBeInTheDocument();

    // Editing a checklist item after signing must invalidate the demonstration signature
    await user.click(groups[0].querySelectorAll('[role="radio"]')[1]); // change to fail
    expect(await screen.findByText('החתימה הקודמת בוטלה עקב שינוי בטופס')).toBeInTheDocument();
    expect(screen.queryByText('תצוגה מקדימה של עותק חתום (הדגמה בלבד)')).not.toBeInTheDocument();
  });

  it('saves and restores a genuine demonstration inspection draft without restoring signature', async () => {
    window.localStorage.clear();
    const user = userEvent.setup();
    renderAtRoute('/inspections?eqId=AC-OR-01');

    expect(await screen.findByRole('heading', {name: /ביקורות/})).toBeInTheDocument();

    const groups = await screen.findAllByRole('radiogroup');
    await user.click(groups[0].querySelectorAll('[role="radio"]')[0]); // pass
    await user.type(screen.getByLabelText('הערה לסעיף 1'), 'בדיקת לחץ תקינה');
    await user.type(screen.getByLabelText('הערות כלליות'), 'הערה כללית לטיוטה');

    await user.click(screen.getByRole('button', {name: /שמירת טיוטה/}));
    expect(await screen.findByText(/טיוטות הדגמה שמורות \(1\)/)).toBeInTheDocument();

    // Clear general notes and item note, then restore draft (prompts because checklist answer is still unsaved)
    await user.clear(screen.getByLabelText('הערות כלליות'));
    await user.clear(screen.getByLabelText('הערה לסעיף 1'));
    await user.click(screen.getByRole('button', {name: /שחזור טיוטה/}));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    await user.click(screen.getByRole('button', {name: /התעלמות משינויים והמשך/}));

    await waitFor(() => {
      expect(screen.getByLabelText('הערות כלליות')).toHaveValue('הערה כללית לטיוטה');
      expect(screen.getByLabelText('הערה לסעיף 1')).toHaveValue('בדיקת לחץ תקינה');
    });
    expect(screen.getByLabelText(/שם מלא לחתימת הדגמה/)).toHaveValue('');
  });

  it('guards clearing the last saved field when switching equipment', async () => {
    window.localStorage.clear();
    const user = userEvent.setup();
    renderAtRoute('/inspections?eqId=AC-OR-01');
    await screen.findAllByRole('radiogroup');
    const notes = screen.getByLabelText('הערות כלליות');
    await user.type(notes, 'הערה');
    await user.click(screen.getByRole('button', {name: /שמירת טיוטה/}));
    await screen.findByText(/טיוטות הדגמה שמורות \(1\)/);
    await user.clear(notes);
    await user.click(screen.getByRole('combobox', {name: /בחירת ציוד/}));
    await user.click(await screen.findByRole('option', {name: /מעלית ראשית/}));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    await user.click(screen.getByRole('button', {name: /ביטול והישארות/}));
    expect(notes).toHaveValue('');
    expect(screen.getByRole('combobox', {name: /בחירת ציוד/})).toHaveTextContent('אוטוקלב גיבוי חדר ניתוח');
  });

  it('does not leak standalone general notes when changing equipment and prompts for confirmation', async () => {
    window.localStorage.clear();
    const user = userEvent.setup();
    renderAtRoute('/inspections?eqId=AC-OR-01');

    expect(await screen.findByRole('heading', {name: /ביקורות/})).toBeInTheDocument();

    // Enter ONLY general notes (leave all checklist items empty)
    const notesInput = screen.getByLabelText('הערות כלליות');
    await user.type(notesInput, 'הערה כללית בלעדית עבור AC-OR-01');
    expect(notesInput).toHaveValue('הערה כללית בלעדית עבור AC-OR-01');

    // Open equipment combobox and select a different equipment item
    await user.click(screen.getByRole('combobox', {name: /בחירת ציוד/}));
    const otherOption = await screen.findByRole('option', {name: /מעלית ראשית/});
    await user.click(otherOption);

    // Must ask for confirmation before discarding unsaved general notes
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    await user.click(screen.getByRole('button', {name: /התעלמות משינויים והמשך/}));

    await waitFor(() => {
      expect(screen.getByLabelText('הערות כלליות')).toHaveValue('');
    });
  });

  it('cancels equipment switch without losing unsaved notes and blocks switch on failed draft save', async () => {
    window.localStorage.clear();
    const user = userEvent.setup();
    renderAtRoute('/inspections?eqId=AC-OR-01');

    expect(await screen.findByRole('heading', {name: /ביקורות/})).toBeInTheDocument();

    // Enter ONLY an item note
    await user.type(await screen.findByLabelText('הערה לסעיף 1'), 'הערת סעיף בלעדית');

    // Attempt switch -> Cancel
    await user.click(screen.getByRole('combobox', {name: /בחירת ציוד/}));
    await user.click(await screen.findByRole('option', {name: /מעלית ראשית/}));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    await user.click(screen.getByRole('button', {name: /ביטול והישארות ברשומה הנוכחית/}));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(screen.getByLabelText('הערה לסעיף 1')).toHaveValue('הערת סעיף בלעדית');

    // Mock localStorage failure -> Save draft and continue MUST NOT switch or discard
    const originalSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = () => {
      throw new Error('QuotaExceededError');
    };
    try {
      await user.click(screen.getByRole('combobox', {name: /בחירת ציוד/}));
      await user.click(await screen.findByRole('option', {name: /מעלית ראשית/}));
      expect(await screen.findByRole('dialog')).toBeInTheDocument();
      await user.click(screen.getByRole('button', {name: /שמירת טיוטה והמשך/}));

      // Dialog remains open and note is untouched
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(screen.getByLabelText('הערה לסעיף 1')).toHaveValue('הערת סעיף בלעדית');
    } finally {
      Storage.prototype.setItem = originalSetItem;
    }

    // Now with storage working, save draft and continue -> switches cleanly and clears form
    await user.click(screen.getByRole('button', {name: /שמירת טיוטה והמשך/}));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(screen.getByLabelText('הערה לסעיף 1')).toHaveValue('');
    });
    expect(await screen.findByText(/טיוטות הדגמה שמורות \(1\)/)).toBeInTheDocument();
  });

  it('prompts before switching templates with unsaved changes and before restoring over unsaved edits', async () => {
    window.localStorage.clear();
    const user = userEvent.setup();
    renderAtRoute('/inspections?eqId=AC-OR-01');

    expect(await screen.findByRole('heading', {name: /ביקורות/})).toBeInTheDocument();

    // Save a draft first
    await user.type(screen.getByLabelText('הערות כלליות'), 'טיוטה ראשונה');
    await user.click(screen.getByRole('button', {name: /שמירת טיוטה/}));
    expect(await screen.findByText(/טיוטות הדגמה שמורות \(1\)/)).toBeInTheDocument();

    // Edit general notes so there are unsaved changes
    await user.type(screen.getByLabelText('הערות כלליות'), ' שינוי חדש');

    // Attempt template switch -> must prompt
    await user.click(screen.getByRole('button', {name: /דגם סבב קבוצה/}));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    await user.click(screen.getByRole('button', {name: /ביטול והישארות ברשומה הנוכחית/}));

    // Attempt restoring draft over unsaved edits -> must prompt
    await user.click(screen.getByRole('button', {name: /שחזור טיוטה/}));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    await user.click(screen.getByRole('button', {name: /התעלמות משינויים והמשך/}));
    await waitFor(() => {
      expect(screen.getByLabelText('הערות כלליות')).toHaveValue('טיוטה ראשונה');
    });
  });

  it('detects standalone technicianName and inspectionDate edits as unsaved changes', async () => {
    window.localStorage.clear();
    const user = userEvent.setup();
    renderAtRoute('/inspections?eqId=AC-OR-01');

    expect(await screen.findByRole('heading', {name: /ביקורות/})).toBeInTheDocument();

    // Edit ONLY technician name
    const techInput = screen.getByLabelText(/מבצע הביקורת/);
    await user.clear(techInput);
    await user.type(techInput, 'טכנאי חלופי');

    await user.click(screen.getByRole('combobox', {name: /בחירת ציוד/}));
    await user.click(await screen.findByRole('option', {name: /מעלית ראשית/}));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    await user.click(screen.getByRole('button', {name: /ביטול והישארות ברשומה הנוכחית/}));
    expect(screen.getByLabelText(/מבצע הביקורת/)).toHaveValue('טכנאי חלופי');
  });

  it('blocks restoring a draft referencing missing equipment while preserving draft, unsaved edits, URL, and allowing explicit deletion', async () => {
    window.localStorage.clear();
    demoInspectionDraftRepository.saveDraft({
      userId: 'demo-tech-1',
      eqId: 'MISSING-EQ-999',
      templateId: 'demo-tpl-single',
      inspectionDate: '2026-12-27',
      technicianName: 'טכנאי הדגמה',
      items: [{index: 0, value: 'pass', note: 'תשובה שמורה'}],
      generalNotes: 'הערה מטיוטה חסרת ציוד',
    });

    const user = userEvent.setup();
    const {history} = renderAtRoute('/inspections?eqId=AC-OR-01');

    expect(await screen.findByRole('heading', {name: /ביקורות/})).toBeInTheDocument();
    expect(await screen.findByText('ציוד לא קיים בקטלוג')).toBeInTheDocument();

    // Enter unsaved notes on current valid equipment
    await user.type(screen.getByLabelText('הערות כלליות'), 'הערות נוכחיות שלא נשמרו');

    // Attempt to restore invalid draft -> blocked without confirm dialog, form/URL/draft preserved
    await user.click(screen.getByRole('button', {name: /שחזור טיוטה/}));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const eqAlert = (await screen.findByText(/שחזור הטיוטה נחסם/)).closest('[role="alert"]');
    expect(eqAlert).toHaveTextContent('MISSING-EQ-999');
    expect(screen.getByLabelText('הערות כלליות')).toHaveValue('הערות נוכחיות שלא נשמרו');
    expect(history.location.href).toContain('eqId=AC-OR-01');
    expect(history.location.href).not.toContain('MISSING-EQ-999');
    expect(demoInspectionDraftRepository.getDraft('demo-tech-1', 'demo-tpl-single', 'MISSING-EQ-999')).not.toBeNull();

    // Explicit deletion removes the invalid draft cleanly
    await user.click(screen.getByRole('button', {name: /מחיקת טיוטה עבור MISSING-EQ-999/}));
    await waitFor(() => {
      expect(demoInspectionDraftRepository.getDraft('demo-tech-1', 'demo-tpl-single', 'MISSING-EQ-999')).toBeNull();
    });
    expect(screen.queryByText(/שחזור הטיוטה נחסם/)).not.toBeInTheDocument();
  });

  it('blocks restoring a draft referencing a missing template and still restores a valid draft alongside it', async () => {
    window.localStorage.clear();
    demoInspectionDraftRepository.saveDraft({
      userId: 'demo-tech-1',
      eqId: 'AC-OR-01',
      templateId: 'demo-tpl-removed',
      inspectionDate: '2026-12-27',
      technicianName: 'טכנאי הדגמה',
      items: [{index: 0, value: 'pass', note: ''}],
      generalNotes: 'תבנית חסרה',
    });
    demoInspectionDraftRepository.saveDraft({
      userId: 'demo-tech-1',
      eqId: 'ELV-MAIN',
      templateId: 'demo-tpl-single',
      inspectionDate: '2026-12-27',
      technicianName: 'טכנאי הדגמה',
      items: [{index: 0, value: 'pass', note: 'תקין'}],
      generalNotes: 'טיוטה תקינה לשחזור',
    });

    const user = userEvent.setup();
    const {history} = renderAtRoute('/inspections?eqId=AC-OR-01');

    expect(await screen.findByText('תבנית לא קיימת')).toBeInTheDocument();
    await user.type(screen.getByLabelText('הערות כלליות'), 'עריכה מקומית');

    const restoreButtons = screen.getAllByRole('button', {name: /שחזור טיוטה/});
    const invalidDraftCard = screen.getByText('תבנית לא קיימת').closest('div.flex-wrap.items-center.justify-between');
    expect(invalidDraftCard).not.toBeNull();
    const invalidRestoreBtn = restoreButtons.find((btn) => invalidDraftCard?.contains(btn));
    const validRestoreBtn = restoreButtons.find((btn) => !invalidDraftCard?.contains(btn));
    expect(invalidRestoreBtn).toBeDefined();
    expect(validRestoreBtn).toBeDefined();

    // Invalid template draft blocked without losing unsaved notes or valid URL
    await user.click(invalidRestoreBtn!);
    const tplAlert = (await screen.findByText(/שחזור הטיוטה נחסם/)).closest('[role="alert"]');
    expect(tplAlert).toHaveTextContent('demo-tpl-removed');
    expect(screen.getByLabelText('הערות כלליות')).toHaveValue('עריכה מקומית');
    expect(history.location.href).toContain('eqId=AC-OR-01');

    // Valid draft still restores cleanly (via confirmation dialog) and clears prior error banner
    await user.click(validRestoreBtn!);
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    await user.click(screen.getByRole('button', {name: /התעלמות משינויים והמשך/}));
    await waitFor(() => {
      expect(screen.getByLabelText('הערות כלליות')).toHaveValue('טיוטה תקינה לשחזור');
    });
    expect(screen.getByLabelText(/שם מלא לחתימת הדגמה/)).toHaveValue('');
    expect(screen.queryByText(/שחזור הטיוטה נחסם/)).not.toBeInTheDocument();
  });

  it('toggles expandable mobile global search bar cleanly and closes it on request', async () => {
    const user = userEvent.setup();
    renderAtRoute('/');

    expect(await screen.findByRole('heading', {name: 'דף הבית'})).toBeInTheDocument();

    const openSearchBtn = screen.getByRole('button', {name: 'פתיחת חיפוש גלובלי'});
    expect(openSearchBtn).toHaveAttribute('aria-expanded', 'false');

    await user.click(openSearchBtn);
    expect(screen.getByRole('button', {name: 'סגירת חיפוש'})).toBeInTheDocument();
    const searchInput = screen.getByLabelText('חיפוש גלובלי');
    expect(searchInput.closest('[data-search-collapsed]')).toHaveAttribute(
      'data-search-collapsed',
      'false',
    );

    await user.type(searchInput, 'ELV-MAIN');
    expect(await screen.findByRole('listbox', {name: 'תוצאות חיפוש'})).toBeInTheDocument();

    await user.click(screen.getByRole('button', {name: 'סגירת חיפוש'}));
    expect(screen.queryByRole('button', {name: 'סגירת חיפוש'})).not.toBeInTheDocument();
    expect(searchInput.closest('[data-search-collapsed]')).toHaveAttribute(
      'data-search-collapsed',
      'true',
    );
  });

  it('updates live checklist progress bar as inspection items are answered', async () => {
    window.localStorage.clear();
    const user = userEvent.setup();
    renderAtRoute('/inspections?eqId=AC-OR-01');

    const progress = (await screen.findByLabelText('התקדמות מילוי סעיפי הביקורת')) as HTMLProgressElement;
    expect(progress.value).toBe(0);
    expect(progress.max).toBeGreaterThanOrEqual(2);

    const groups = await screen.findAllByRole('radiogroup');
    await user.click(groups[0].querySelectorAll('[role="radio"]')[0]); // pass
    expect(progress.value).toBe(1);

    await user.click(groups[1].querySelectorAll('[role="radio"]')[1]); // fail
    expect(progress.value).toBe(2);
    expect(screen.getByText('1 ליקויים')).toBeInTheDocument();
  });
});
