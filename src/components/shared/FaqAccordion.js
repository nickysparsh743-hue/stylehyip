'use client';

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';

export default function FaqAccordion({ faqs = [], idPrefix = 'faq' }) {
    const [openId, setOpenId] = useState(null);

    return (
        <div className="space-y-3">
            {faqs.map((faq, index) => {
                const id = `${idPrefix}-${faq.id || index}`;
                const isOpen = openId === id;
                return (
                    <article key={faq.id || id} className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
                        <h3>
                            <button
                                id={`${id}-trigger`}
                                type="button"
                                aria-expanded={isOpen}
                                aria-controls={`${id}-panel`}
                                onClick={() => setOpenId(isOpen ? null : id)}
                                className="flex min-h-14 w-full items-center justify-between gap-4 px-4 py-4 text-left text-sm font-semibold text-stone-900 transition hover:bg-stone-50 focus-visible:relative sm:px-6 sm:text-base"
                            >
                                <span className="min-w-0 break-words">{faq.question}</span>
                                <ChevronDown size={18} strokeWidth={1.75} aria-hidden="true" className={`shrink-0 text-[#777777] transition-transform duration-300 ${isOpen ? 'rotate-180 text-[#C8A24C]' : ''}`} />
                            </button>
                        </h3>
                        <div
                            id={`${id}-panel`}
                            role="region"
                            aria-labelledby={`${id}-trigger`}
                            aria-hidden={!isOpen}
                            className={`grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none ${isOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}
                        >
                            <div className="overflow-hidden">
                                <p className="whitespace-pre-wrap break-words px-4 pb-5 text-sm leading-7 text-stone-600 sm:px-6">{faq.answer || 'Please contact our support team for current information about this question.'}</p>
                            </div>
                        </div>
                    </article>
                );
            })}
        </div>
    );
}
