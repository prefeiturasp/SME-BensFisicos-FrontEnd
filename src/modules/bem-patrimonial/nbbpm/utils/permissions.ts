import type { User } from '@/auth/auth.service';

type NbbpmPermissionFields = Partial<Pick<User, 'is_gestor_patrimonio'>>;

/**
 * Consulta de NBBPMs: o backend permite gestor de patrimônio e superusuário.
 * Como todo superusuário também possui o grupo de gestor, a checagem local usa
 * apenas `is_gestor_patrimonio`. O backend continua sendo a fonte da verdade.
 */
export function canAccessNbbpm(user: NbbpmPermissionFields | null | undefined) {
  return Boolean(user?.is_gestor_patrimonio);
}
