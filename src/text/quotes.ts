import { withoutInvisible } from './invisible.js';

const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ' };

/**
 * The words that a reader sees, in a form that can be compared. Line breaks, extra spaces, Markdown marks, HTML
 * and the kinds of quotation marks and dashes make no difference. HTML comments are left out, because nobody sees them.
 */
export function plainWords(text: string): string {
  return withoutInvisible(text)
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)\s]*(?:\s+"[^"]*")?\)/g, '$1')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/?[a-z][^<>]*>/gi, '')
    .replace(/&(?:amp|lt|gt|quot|#39|nbsp);/g, (entity) => ENTITIES[entity] ?? entity)
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:>\s*)*(?:#{1,6}\s+|[-*+]\s+(?:\[[ xX]\]\s+)?|\d+[.)]\s+)?/, ''))
    .join(' ')
    .replace(/[*_`~|\\]+/g, '')
    .replace(/[“”„‟«»״″]/g, '"')
    .replace(/[‘’‚‛׳′]/g, "'")
    .replace(/''/g, '"')
    .replace(/[\u2010-\u2015\u05be]/g, '-')
    .replace(/…/g, '...')
    .replace(/\s+/g, ' ')
    .trim();
}

export function containsQuote(text: string, quote: string): boolean {
  const wanted = plainWords(quote);
  return wanted.length > 0 && plainWords(text).includes(wanted);
}
