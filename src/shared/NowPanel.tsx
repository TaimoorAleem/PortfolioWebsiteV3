import { NOW_WORKING } from '../data';
import { NewsPanel } from './NewsPanel';

type Item = (typeof NOW_WORKING)[number];

/**
 * "Currently working on": the live half of the home news, as a NOW list.
 *   NOW ------------------------------------------------
 *   >  Ember at IgnisXR    Edge AI for firefighter helmets
 * Each row opens what it names.
 */
export function NowPanel({ onOpen, className }: { onOpen: (item: Item) => void; className?: string }) {
  return (
    <NewsPanel
      className={className}
      title="NOW"
      mark=">"
      label="Currently working on"
      items={NOW_WORKING.map((n) => ({ label: n.label, onOpen: () => onOpen(n) }))}
    />
  );
}
