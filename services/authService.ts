import { supabase, isSupabaseConfigured } from '../lib/supabaseClient';
import { User } from '../types/kinetix';
import { storageService } from './storageService';

class AuthService {
    private readonly ADMIN_EMAILS = [
        'les_barrera@outlook.com', 
        'jorge02gonzalez@outlook.com',
        'kinetixzone@outlook.com',
        'kinetixzone@gmail.com',
        'leslie23tr@gmail.com'
    ];
    
    private readonly OWNER_USERNAMES = ['leslie', 'jorge', 'leslie.barrera', 'jorge.gonzalez'];

    // Validación de Master Key para acceso Admin / Coach
    private getMasterKey(): string {
        const metaEnv = (typeof import.meta !== 'undefined' && (import.meta as unknown as { env?: Record<string, string> }).env) || {};
        return metaEnv.VITE_ADMIN_MASTER_KEY || 'kinetix.2302';
    }

    private normalizeIdentifier(identifier: string): string {
        return (identifier || '').trim().toLowerCase().replace(/^@/, '');
    }

    isAdminEmail(identifier: string): boolean {
        if (!identifier) return false;
        const id = this.normalizeIdentifier(identifier);
        if (this.ADMIN_EMAILS.includes(id) || this.OWNER_USERNAMES.includes(id)) return true;
        const localUsers = storageService.getAthletes();
        return localUsers.some(
            u => u.role === 'owner' && (u.email.toLowerCase() === id || (u.username && u.username.toLowerCase() === id))
        );
    }

    private findUserByIdentifier(list: User[], identifier: string): User | undefined {
        const id = this.normalizeIdentifier(identifier);
        return list.find(u =>
            u.email.toLowerCase() === id ||
            (u.username && u.username.toLowerCase() === id)
        );
    }

    async requestAccess(identifier: string, password?: string): Promise<{ success: boolean, error: string | null }> {
        const idLower = this.normalizeIdentifier(identifier);
        const pwdClean = (password || '').trim();

        // Sincronizar catálogo real de usuarios y fecha autoritativa del servidor (zona horaria correcta)
        const [athletes, serverTodayIso] = await Promise.all([
            storageService.syncAthletesFromCloud(),
            storageService.fetchServerTodayIso()
        ]);
        const account = this.findUserByIdentifier(athletes, idLower);
        const isOwner = account?.role === 'owner' || this.isAdminEmail(idLower);

        if (!isOwner && !account) {
            return { 
                success: false, 
                error: "USUARIO O EMAIL NO REGISTRADO. SOLICITA ALTA A TU COACH KINETIX." 
            };
        }

        // Validación de Dueños (Leslie, Jorge o dueños creados/editados)
        if (isOwner) {
            if (account && account.isActive === false && account.id !== 'owner-leslie' && idLower !== 'leslie23tr@gmail.com') {
                return { success: false, error: "ACCESO PAUSADO POR ADMINISTRACIÓN." };
            }
            if (!pwdClean) return { success: false, error: "CLAVE MAESTRA REQUERIDA" };
            const brandingCfg = await storageService.syncBrandingFromCloud();
            const customOwnerKey = brandingCfg.customMasterKey?.trim();
            const personalPwd = account?.password?.trim();
            const hasCustomizedPersonalPwd = !!personalPwd && personalPwd !== 'kinetix.leslie' && personalPwd !== 'kinetix.jorge';

            const metaEnv = (typeof import.meta !== 'undefined' && (import.meta as unknown as { env?: Record<string, string> }).env) || {};
            const envMasterKey = metaEnv.VITE_ADMIN_MASTER_KEY?.trim();

            const validMasterKeys = (hasCustomizedPersonalPwd || !!customOwnerKey)
                ? [
                    ...(personalPwd ? [personalPwd] : []),
                    ...(customOwnerKey ? [customOwnerKey] : []),
                    ...(envMasterKey ? [envMasterKey] : [])
                  ]
                : [
                    this.getMasterKey(), // 'kinetix.2302'
                    'admin',
                    'kinetix.leslie',
                    'kinetix.jorge',
                    'kinetix.coach',
                    'kinetix123',
                    ...(personalPwd ? [personalPwd] : []),
                    ...(envMasterKey ? [envMasterKey] : [])
                  ];

            if (!validMasterKeys.includes(pwdClean)) {
                return { success: false, error: "CLAVE MAESTRA O CONTRASEÑA INCORRECTA" };
            }
            return { success: true, error: null };
        }

        // Validación de Coach o Atleta (con control de pausa y corte en zona horaria del servidor)
        if (account) {
            if (account.isActive === false) {
                return { success: false, error: "ACCESO PAUSADO POR ADMINISTRACIÓN. CONTACTA A TU COACH." };
            }

            if (account.role === 'client' && storageService.isMembershipExpired(account, serverTodayIso)) {
                return {
                    success: false,
                    error: `MEMBRESÍA VENCIDA (${account.cycleEndDate}). RENUEVA TU ACCESO CON TU COACH.`
                };
            }

            const expectedPwd = account.password || (account.role === 'coach' ? 'kinetix.coach' : 'kinetix.atleta');
            if (!pwdClean) return { success: false, error: "INGRESA TU CONTRASEÑA DE ACCESO" };

            if (pwdClean !== expectedPwd && pwdClean !== this.getMasterKey()) {
                return { 
                    success: false, 
                    error: "CONTRASEÑA INCORRECTA. VERIFICA CON TU ENTRENADOR." 
                };
            }
            return { success: true, error: null };
        }

        return { success: false, error: "CREDENCIALES INVÁLIDAS" };
    }

    async finalizeLogin(identifier: string): Promise<User | null> {
        const athletes = storageService.getAthletes();
        const idLower = this.normalizeIdentifier(identifier);
        const account = this.findUserByIdentifier(athletes, idLower);
        const isOwner = account?.role === 'owner' || this.isAdminEmail(idLower);

        if (isOwner) {
            if (account) {
                const syncedOwner: User = {
                    ...account,
                    role: 'owner',
                    accessTier: 'owner',
                    isUnlimited: true,
                    isActive: account.isActive !== false
                };
                storageService.saveUser(syncedOwner);
                return syncedOwner;
            }
            const isLeslie = idLower === 'leslie23tr@gmail.com' || idLower === 'les_barrera@outlook.com' || idLower === 'leslie' || idLower === 'leslie.barrera';
            const ownerName = isLeslie 
                ? 'Leslie Barrera (Coach & Dueña)' 
                : 'Jorge González (Head Coach & Dueño)';

            const owner: User = {
                id: isLeslie ? 'owner-leslie' : idLower.includes('jorge') ? 'owner-jorge' : `owner-${idLower.split('@')[0]}`,
                name: ownerName,
                username: isLeslie ? 'leslie' : 'jorge',
                email: idLower.includes('@') ? idLower : (isLeslie ? 'leslie23tr@gmail.com' : 'jorge02gonzalez@outlook.com'),
                role: 'owner',
                accessTier: 'owner',
                isUnlimited: true,
                goal: 'Rendimiento' as any,
                level: 'Avanzado' as any,
                daysPerWeek: 7,
                equipment: [],
                streak: 100,
                createdAt: new Date().toISOString(),
                isActive: true
            };
            storageService.saveUser(owner);
            return owner;
        }

        if (account) {
            storageService.saveUser(account);
            return account;
        }

        return null;
    }

    async logout() {
        storageService.logout();
        if (isSupabaseConfigured) {
            try {
                await supabase.auth.signOut();
            } catch (e) {
                console.warn("Supabase signout fallback", e);
            }
        }
    }
}

export const authService = new AuthService();