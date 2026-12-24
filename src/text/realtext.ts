const NO_ANSWER = ['_no response_', 'no response', 'n/a', 'none'];

/**
 * The text of an issue without the parts that say nothing about it: template headings, quoted lines, images, link
 * addresses, empty answers, comments that only show in the source, and Markdown marks. Code counts.
 */
export function realText(body: string): string {
  let inCode = false;
  const kept: string[] = [];
  for (const raw of body.replaceAll('\r', '').replace(/<!--[\s\S]*?-->/g, ' ').split('\n')) {
    const line = raw.trim();
    const isFence = /^(```|~~~)/.test(line);
    if (isFence) inCode = !inCode;
    const isCode = inCode || isFence;
    if (!isCode && (/^#{1,6}\s/.test(line) || line.startsWith('>') || NO_ANSWER.includes(line.toLowerCase()))) continue;
    kept.push(
      line
        .replace(/!\[[^\]]*\]\([^)]*\)|<img[^>]*>/g, ' ')
        .replace(/https?:\/\/\S+/g, ' ')
        .replace(/^[-*]\s*\[[ xX]\]\s*/, '')
        .replace(/[`*_~|]+/g, ''),
    );
  }
  return kept.join(' ').replace(/\s+/g, ' ').trim();
}

export const characters = (text: string): number => [...text].length;
