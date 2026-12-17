'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';

type PaymentState = 'checking' | 'completed' | 'unverified';

interface BookingRecord {
  id: string;
  paymentStatus?: string;
  payments?: Array<{ status: string }>;
}

function SuccessContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const locale = (params?.locale as string) || 'en';
  const isAr = locale === 'ar';
  const bookingId = searchParams.get('bookingId');
  const [paymentState, setPaymentState] = useState<PaymentState>('checking');

  useEffect(() => {
    let active = true;
    if (!bookingId) {
      setPaymentState('unverified');
      return () => { active = false; };
    }

    fetch('/api/bookings?limit=50')
      .then(async (response) => response.ok ? response.json() : null)
      .then((data: { bookings?: BookingRecord[] } | null) => {
        if (!active) { return; }
        const booking = data?.bookings?.find((item) => item.id === bookingId);
        const paymentCompleted = booking?.paymentStatus === 'paid'
          || booking?.payments?.some((payment) => payment.status === 'completed') === true;
        setPaymentState(paymentCompleted ? 'completed' : 'unverified');
      })
      .catch(() => { if (active) { setPaymentState('unverified'); } });

    return () => { active = false; };
  }, [bookingId]);

  const title = isAr ? 'حالة الدفع' : 'Payment status';
  const message = paymentState === 'checking'
    ? (isAr ? 'جارٍ التحقق من حالة الدفع…' : 'Checking your payment status…')
    : paymentState === 'completed'
      ? (isAr
        ? 'تم تسجيل دفعة Pi. لم يؤكد أي مورد حجزاً فندقياً، وهذه الدفعة لا تعني وجود حجز مؤكد.'
        : 'The Pi payment is recorded. No supplier confirmed a hotel reservation, so this payment is not a confirmed booking.')
      : (isAr
        ? 'تعذر التحقق من اكتمال الدفع هنا. راجع سجل معاملات Pi. لا يوجد حجز فندقي مؤكد.'
        : 'A completed payment could not be verified here. Check your Pi transaction history. No hotel reservation is confirmed.');

  return (
    <main dir={isAr ? 'rtl' : 'ltr'} style={{ maxWidth: 560, margin: '0 auto', padding: '6rem 1.5rem', textAlign: 'center' }}>
      <h1 style={{ fontSize: '1.8rem', marginBottom: '1rem' }}>{title}</h1>
      <p role="status" aria-live="polite" style={{ opacity: 0.9, marginBottom: '0.75rem', lineHeight: 1.7 }}>{message}</p>
      <p style={{ opacity: 0.75, marginBottom: '1.5rem', lineHeight: 1.7 }}>
        {isAr
          ? 'حجوزات الفنادق غير متاحة حالياً. إذا خُصمت Pi، تواصل مع الدعم وأرفق معرّف المعاملة من Pi.'
          : 'Hotel bookings are not open yet. If Pi was deducted, contact support with the transaction ID from Pi.'}
      </p>
      <Link href={`/${locale}/bookings`} className="vg-btn-outline">
        {isAr ? 'عرض حجوزاتي' : 'View my bookings'}
      </Link>
    </main>
  );
}

export default function BookingSuccessPage() {
  return (
    <Suspense fallback={null}>
      <SuccessContent />
    </Suspense>
  );
}
