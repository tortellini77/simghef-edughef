import { AdminRole } from '../types';

export interface AdminLoginAccount {
  role: AdminRole;
  username: string;
  aliases: string[];
  label: string;
  description: string;
  initialPassword: string;
}

export const ADMIN_LOGIN_ACCOUNTS: AdminLoginAccount[] = [
  {
    role: 'admin',
    username: 'admin',
    aliases: ['administrateur'],
    label: 'Administrateur',
    description: 'Acces complet : fiches, documents, exports et reinitialisation.',
    initialPassword: 'simuweb-demo',
  },
  {
    role: 'secretary',
    username: 'secretaire',
    aliases: ['secrétaire', 'secretariat', 'secrétariat'],
    label: 'Secretaire',
    description: 'Suivi des sessions, inscriptions, emargements et exports.',
    initialPassword: 'simuweb-secretaire',
  },
];

export function findAdminLoginAccount(inputUsername: string) {
  const normalizedUsername = inputUsername.trim().toLowerCase();

  return ADMIN_LOGIN_ACCOUNTS.find((account) => {
    const acceptedUsernames = [account.username, ...account.aliases].map((value) => value.toLowerCase());
    return acceptedUsernames.includes(normalizedUsername);
  });
}
