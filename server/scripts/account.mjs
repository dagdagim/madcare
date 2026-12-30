// Opens the first administrator account, or lets an administrator back in who has lost the password.
//
//   npm run build
//   npm run account -- name@hospital.com                  a new temporary password for an account that exists
//   npm run account -- name@hospital.com "Full Name"      a new main administrator
//
// It works on the database in DATABASE_URL (from the environment or server/.env).
import 'dotenv/config';
import { closeDB, connectTo } from '../dist/db/client.js';
import { plus, repos } from '../dist/config/repo.js';
import { hashPassword, temporaryPassword } from '../dist/services/passwords.js';

const email = String(process.argv[2] || '').toLowerCase().trim(), name = String(process.argv[3] || '').trim();
const main = async () => {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set.');
  if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error('Write the email address: npm run account -- name@hospital.com "Full Name"');
  await connectTo(process.env.DATABASE_URL);
  const password = temporaryPassword(), passwordHash = await hashPassword(password);
  const user = await repos.users.findOne({ email });
  if (!user && !name) throw new Error(`There is no account with ${email}. To open a new main administrator, add the full name.`);
  if (user && name) throw new Error(`${email} already has an account (${user.role}). Leave the name out to give it a new password.`);
  if (user) await repos.users.updateOne({ _id: user._id }, { passwordHash, mustChangePassword: true, signInVersion: plus(1), closedAt: null });
  else await repos.users.create({ name, email, passwordHash, role: 'super_admin', department: 'Administration', mustChangePassword: true });
  await repos.auditLogs.create({ userId: 'system', userName: 'Server command', userRole: 'system', action: user ? 'RESET_PASSWORD' : 'CREATE_USER', details: `${user ? 'Gave a temporary password to' : 'Opened a main administrator account for'} ${user?.name || name} (${user?.role || 'super_admin'})`, ipAddress: '127.0.0.1' });
  console.log(`${user ? 'New password for' : 'New main administrator'} ${email}\nTemporary password: ${password}\nIt works until the first sign-in. Then the person chooses their own.`);
};
main().catch(err => { console.error(err.message); process.exitCode = 1; }).finally(closeDB);
