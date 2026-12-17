import { createSupabaseServerClient } from '../supabase/server';

export async function getAdminUsers() {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.from('profiles').select('*').order('created_at', { ascending: false });

    if (error) {
        throw error;
    }

    return data || [];
}
