'use client';

import { createContext, useContext, useEffect, useMemo, useState, useCallback } from 'react';
import { createSupabaseBrowserClient } from '../supabase/client';

const AuthContext = createContext(null);

const normalizeRole = (value) => {
    if (!value || typeof value !== 'string') {
        return null;
    }
    return value.trim().toLowerCase();
};

export function AuthProvider({ children }) {
    const [supabase] = useState(() => createSupabaseBrowserClient());
    const [user, setUser] = useState(null);
    const [profile, setProfile] = useState(null);
    const [role, setRole] = useState(null);
    const [loading, setLoading] = useState(true);

    const loadProfile = useCallback(async (userId) => {
        if (!userId) {
            setProfile(null);
            setRole(null);
            return null;
        }

        const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
        if (error) {
            console.error(error);
            setProfile(null);
            setRole(null);
            return null;
        }

        const nextProfile = data || null;
        const nextRole = normalizeRole(nextProfile?.role);
        setProfile(nextProfile);
        setRole(nextRole);
        return nextProfile;
    }, [supabase]);

    useEffect(() => {
        let subscription;

        async function loadSession() {
            try {
                const {
                    data: { session },
                    error,
                } = await supabase.auth.getSession();

                if (error) {
                    throw error;
                }

                const currentUser = session?.user ?? null;
                setUser(currentUser);
                if (currentUser) {
                    await loadProfile(currentUser.id);
                } else {
                    setProfile(null);
                    setRole(null);
                }

                subscription = supabase.auth.onAuthStateChange(async (_event, nextSession) => {
                    const nextUser = nextSession?.user ?? null;
                    setUser(nextUser);
                    if (nextUser) {
                        await loadProfile(nextUser.id);
                    } else {
                        setProfile(null);
                        setRole(null);
                    }
                });
            } catch (error) {
                console.error('Unable to restore the Supabase session', error);
                setUser(null);
                setProfile(null);
                setRole(null);
                try {
                    await supabase.auth.signOut();
                } catch {
                    // The local auth state is already cleared even if Supabase cleanup fails.
                }
            } finally {
                setLoading(false);
            }
        }

        loadSession();

        return () => {
            if (subscription?.data?.subscription) {
                subscription.data.subscription.unsubscribe();
            }
        };
    }, [loadProfile, supabase]);

    const signUp = async () => {
        return { error: new Error('Public registration is disabled. Please sign in with an invitation from the store admin.') };
    };

    const signIn = useCallback(async ({ email, password }) => {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error || !data?.user) {
            return { data, error };
        }

        setUser(data.user);
        const nextProfile = await loadProfile(data.user.id);
        const expiredBlock = nextProfile?.account_status === 'blocked'
            && nextProfile.account_status_until
            && new Date(nextProfile.account_status_until).getTime() <= Date.now();
        if (!nextProfile || nextProfile.is_active === false || (nextProfile.account_status !== 'active' && !expiredBlock)) {
            await supabase.auth.signOut();
            setUser(null);
            setProfile(null);
            setRole(null);
            const message = nextProfile?.account_status === 'banned'
                ? 'This account has been banned.'
                : nextProfile?.account_status === 'blocked'
                    ? 'This account is currently blocked.'
                    : 'This account is not active yet. Complete account activation or contact the store team.';
            return { data, error: new Error(message), profile: nextProfile };
        }
        return { data, error, profile: nextProfile };
    }, [loadProfile, supabase]);

    const signOut = useCallback(async () => {
        await supabase.auth.signOut();
        setUser(null);
        setProfile(null);
        setRole(null);
    }, [supabase]);

    const refreshProfile = useCallback(async (userId = user?.id) => {
        return loadProfile(userId);
    }, [loadProfile, user?.id]);

    const value = useMemo(
        () => ({ user, profile, role, loading, signUp, signIn, signOut, supabase, refreshProfile }),
        [user, profile, role, loading, signIn, signOut, supabase, refreshProfile]
    );

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth must be used within AuthProvider');
    }
    return context;
}
