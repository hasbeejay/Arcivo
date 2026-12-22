/** Use the first readable Markdown line without changing the stored note. */
export function noteTitle(body: string): string {
  for (const line of body.split(/\r?\n/)) {
    const text = line.trim()
      .replace(/^(?:>\s*)+/, '')
      .replace(/^(?:#{1,6}|[-*+]|\d+[.)])\s+/, '')
      .replace(/^\[[ xX]\]\s*/, '')
      .replace(/!?\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/[*\x60~]|__/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!text || /^[-_=]+$/.test(text)) continue;
    const chars = Array.from(text);
    if (chars.length <= 72) return text;
    const start = chars.slice(0, 71).join('');
    const shortened = start.replace(/\s+\S*$/, '');
    return (shortened.length >= 40 ? shortened : start).trimEnd() + '…';
  }
  return 'Untitled note';
}

