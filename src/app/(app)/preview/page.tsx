import type { Metadata } from 'next';
import { RulesPreview } from './RulesPreview';

export const metadata: Metadata = { title: 'Rules Preview · ESRM' };

/**
 * TEMPORARY test page for the rules engine: no login, no database, nothing is saved.
 * Replaced by the real form pages in build steps 4-9.
 */
export default function PreviewPage() {
  return <RulesPreview />;
}
