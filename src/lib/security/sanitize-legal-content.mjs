import sanitizeHtml from 'sanitize-html';

const LEGAL_CONTENT_OPTIONS = {
    allowedTags: [
        'a', 'blockquote', 'br', 'caption', 'div', 'em', 'h1', 'h2', 'h3', 'h4',
        'hr', 'li', 'ol', 'p', 'strong', 'table', 'tbody', 'td', 'th', 'thead',
        'tr', 'u', 'ul',
    ],
    allowedAttributes: {
        a: ['href', 'name', 'target', 'rel'],
        th: ['colspan', 'rowspan'],
        td: ['colspan', 'rowspan'],
    },
    allowedSchemes: ['http', 'https', 'mailto', 'tel'],
    transformTags: {
        a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer' }, true),
    },
};

export function sanitizeLegalContent(content) {
    if (typeof content !== 'string') return '';
    return sanitizeHtml(content, LEGAL_CONTENT_OPTIONS);
}