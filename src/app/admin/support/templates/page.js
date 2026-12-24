import SupportEmailTemplatesManager from '@/components/admin/SupportEmailTemplatesManager';

export const metadata = { title: 'Support email templates', robots: { index: false, follow: false } };

export default function AdminSupportTemplatesPage() {
    return <SupportEmailTemplatesManager />;
}
