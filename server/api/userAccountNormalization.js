export function normalizeUserSessionRow(row) {
  return {
    userId: row.id,
    login: row.login,
    email: row.email,
    fullName: row.full_name,
    accountRole: row.account_role === 'trainer' ? 'trainer' : 'participant',
  };
}