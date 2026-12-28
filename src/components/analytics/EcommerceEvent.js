'use client';

import { useEffect } from 'react';
import { trackEcommerceEvent } from '@/lib/analytics';

export default function EcommerceEvent({ name, payload }) {
    useEffect(() => {
        trackEcommerceEvent(name, payload);
    }, [name, payload]);
    return null;
}
