import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ReviewBeforeSubmit } from './ReviewBeforeSubmit';

const render = (over: Partial<Parameters<typeof ReviewBeforeSubmit>[0]> = {}) =>
  renderToStaticMarkup(
    <ReviewBeforeSubmit
      sections={[{ title: '1. Customer details', rows: [{ label: 'Customer Name', value: 'Acme <Ltd>', comment: 'Seen on site' }, { label: 'Sector', value: '—' }] }]}
      categoryText="Category B"
      goesTo="Kofi Supervisor"
      submitting={false}
      error=""
      submitLabel="Submit to supervisor"
      onBack={() => {}}
      onSubmit={() => {}}
      {...over}
    />,
  );

describe('ReviewBeforeSubmit', () => {
  it('warns that the application cannot be edited, and shows the category, who it goes to and every answer', () => {
    const html = render();
    expect(html).toContain('You cannot edit this application after you submit it.');
    expect(html).toContain('Category B');
    expect(html).toContain('Kofi Supervisor');
    expect(html).toContain('Customer Name');
    expect(html).toContain('Comments: Seen on site');
    expect(html).toContain('Submit to supervisor');
    expect(html).toContain('Back to the form');
  });

  it('escapes what the RM typed', () => {
    const html = render();
    expect(html).toContain('Acme &lt;Ltd&gt;');
    expect(html).not.toContain('Acme <Ltd>');
  });

  it('is a modal dialog, shows a submit error, and disables both buttons while submitting', () => {
    const html = render({ error: 'Could not submit.', submitting: true });
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('Could not submit.');
    expect(html.match(/disabled=""/g)).toHaveLength(2);
    expect(html).toContain('Submitting…');
  });
});
