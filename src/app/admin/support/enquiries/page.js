import SupportEnquiriesManager from '@/components/admin/SupportEnquiriesManager';

export const metadata = { title: 'Customer enquiries', robots: { index: false, follow: false } };

export default function AdminSupportEnquiriesPage() {
    return <SupportEnquiriesManager />;
}
