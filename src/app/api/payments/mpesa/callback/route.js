import { NextResponse } from 'next/server';
import { processMpesaCallback } from '@/lib/mpesa/callback';
import { readStkCallback } from '@/lib/mpesa/contract';

export async function POST(request) {
    const receivedAt = new Date().toISOString();
    let payload;
    try {
        payload = await request.json();
        const callback = readStkCallback(payload);
        console.info('[mpesa.callback.received]', JSON.stringify({
            timestamp: receivedAt,
            checkoutRequestId: callback.checkoutRequestId,
            merchantRequestId: callback.merchantRequestId,
            resultCode: callback.resultCode,
            resultDesc: callback.resultDescription,
        }));

        try {
            const result = await processMpesaCallback(payload);
            console.info('[mpesa.callback.processed]', JSON.stringify({
                timestamp: new Date().toISOString(),
                checkoutRequestId: callback.checkoutRequestId,
                acknowledged: result?.acknowledged === true,
                outcome: result?.status || 'unknown',
                duplicate: result?.duplicate === true,
                paymentRecordFound: Boolean(result?.paymentId),
            }));
        } catch (processingError) {
            console.error('[mpesa.callback.processing_failed]', JSON.stringify({
                timestamp: new Date().toISOString(),
                checkoutRequestId: callback.checkoutRequestId,
                merchantRequestId: callback.merchantRequestId,
                error: processingError instanceof Error ? processingError.message : 'Callback processing failed',
            }));
        }

        return NextResponse.json({ ResultCode: 0, ResultDesc: 'Accepted' });
    } catch (validationError) {
        console.warn('[mpesa.callback.invalid]', JSON.stringify({
            timestamp: receivedAt,
            error: validationError instanceof Error ? validationError.message : 'Invalid Safaricom callback payload',
        }));
        return NextResponse.json({ ResultCode: 1, ResultDesc: 'Invalid callback payload.' }, { status: 400 });
    }
}
