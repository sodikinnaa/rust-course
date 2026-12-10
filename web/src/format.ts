// Small, dependency-free helpers for turning data into safe HTML.

export const esc = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** Hints are authored with `backticks` for code. Input must already be escaped. */
export const inlineCode = (escaped: string): string => escaped.replace(/`([^`]+)`/g, '<code>$1</code>');

/** One belt per module, in the order of the course. `on` is the check-mark colour that stays legible on the belt. */
export const BELTS = [
  { name: 'Yellow', color: '#e2b83b', on: '#1b2236' },
  { name: 'Orange', color: '#dc7f32', on: '#1b2236' },
  { name: 'Green', color: '#7f9f2f', on: '#1b2236' },
  { name: 'Blue', color: '#3f67bd', on: '#ffffff' },
  { name: 'Brown', color: '#8a5a3c', on: '#ffffff' },
  { name: 'Black', color: '#1b2236', on: '#ffffff' },
] as const;

export function beltFor(moduleIndex: number): (typeof BELTS)[number] {
  return BELTS[moduleIndex % BELTS.length] as (typeof BELTS)[number];
}

/** Colours rustc-style diagnostics (error[E0308], -->, |, ^^^^, help:, note:) in the console. */
export function colorizeDiagnostics(text: string): string {
  return text
    .split('\n')
    .map((raw) => {
      let line = esc(raw);
      const isMarkerRow = /^\s*\|/.test(raw); // gutter without a line number: carets live here
      line = line
        .replace(/^(error(?:\[[A-Za-z0-9]+\])?)(:)/, '<span class="d-err">$1</span>$2')
        .replace(/^(warning)(:)/, '<span class="d-warn">$1</span>$2')
        .replace(/^(\s*)(--&gt;|:::)/, '$1<span class="d-loc">$2</span>')
        .replace(/^(\s*\d*\s*)(\|)/, '$1<span class="d-gut">$2</span>')
        .replace(/^(\s*=?\s*)(help|note)(:)/, '$1<span class="d-note">$2</span>$3');
      if (isMarkerRow) line = line.replace(/(\^+)/g, '<span class="d-err">$1</span>');
      return line;
    })
    .join('\n');
}

export function seconds(ms: number): string {
  return `${(ms / 1000).toFixed(1)} s`;
}
