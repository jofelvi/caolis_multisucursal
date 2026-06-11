/**
 * Script de Migración de Passwords: Firebase Auth → MongoDB
 *
 * Firebase Auth NO permite exportar password hashes directamente.
 * Este script implementa "login dual temporal":
 *
 * Estrategia:
 * 1. Para cada usuario en MongoDB (ya migrado desde Firestore 'users')
 * 2. Si no tiene passwordHash → intentar login con Firebase Auth
 * 3. Si funciona → hashear con bcrypt y guardar en MongoDB
 * 4. Si no funciona → marcar para reset manual
 *
 * NOTA: Este script necesita las contraseñas de los usuarios.
 * Para producción, usar la estrategia de "login dual" donde
 * al primer login exitoso contra Firebase, se guarda el hash en MongoDB.
 *
 * Alternativa más práctica: implementar login dual en el AuthService de NestJS.
 *
 * Uso:
 *   node scripts/migration/migrate-passwords.mjs
 */

import { MongoClient } from 'mongodb';
import bcrypt from 'bcrypt';
import dotenv from 'dotenv';
import { resolve } from 'path';

dotenv.config({ path: resolve(process.cwd(), '.env.local') });

const FIREBASE_API_KEY = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/arena';

/**
 * Implementación recomendada: Login dual en NestJS AuthService
 *
 * En auth.service.ts, agregar fallback a Firebase:
 *
 * async login(loginDto: LoginDto) {
 *   const user = await this.userModel.findOne({ email: loginDto.email });
 *   if (!user) throw new UnauthorizedException();
 *
 *   // Si ya tiene hash en MongoDB, verificar directamente
 *   if (user.passwordHash) {
 *     const isValid = await bcrypt.compare(loginDto.password, user.passwordHash);
 *     if (!isValid) throw new UnauthorizedException();
 *     return this.generateTokenResponse(user);
 *   }
 *
 *   // Si NO tiene hash, intentar con Firebase Auth como fallback
 *   try {
 *     const firebaseRes = await fetch(
 *       `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${FIREBASE_API_KEY}`,
 *       {
 *         method: 'POST',
 *         headers: { 'Content-Type': 'application/json' },
 *         body: JSON.stringify({ email: loginDto.email, password: loginDto.password, returnSecureToken: true }),
 *       }
 *     );
 *
 *     if (!firebaseRes.ok) throw new UnauthorizedException();
 *
 *     // Login exitoso en Firebase → guardar hash en MongoDB para futuros logins
 *     const passwordHash = await bcrypt.hash(loginDto.password, 10);
 *     await this.userModel.updateOne(
 *       { _id: user._id },
 *       { $set: { passwordHash, firebaseAuthMigrated: true } }
 *     );
 *     console.log(`✅ Password migrado para ${user.email}`);
 *
 *     return this.generateTokenResponse(user);
 *   } catch {
 *     throw new UnauthorizedException('Credenciales invalidas');
 *   }
 * }
 */

async function main() {
  console.log('═══════════════════════════════════════════════════');
  console.log('   MIGRACIÓN DE PASSWORDS');
  console.log('   Firebase Auth → MongoDB (bcrypt)');
  console.log('═══════════════════════════════════════════════════\n');

  const client = new MongoClient(MONGODB_URI);
  await client.connect();
  const db = client.db();

  const users = await db.collection('users').find({}).toArray();
  console.log(`Total usuarios en MongoDB: ${users.length}`);

  const withHash = users.filter((u) => u.passwordHash);
  const withoutHash = users.filter((u) => !u.passwordHash);

  console.log(`  Con passwordHash: ${withHash.length}`);
  console.log(`  Sin passwordHash: ${withoutHash.length}`);

  if (withoutHash.length > 0) {
    console.log('\n⚠️  Usuarios sin passwordHash (necesitan login dual o reset):');
    for (const u of withoutHash) {
      console.log(`  - ${u.email} (role: ${u.role})`);
    }

    console.log(`
╔══════════════════════════════════════════════════════════════╗
║  RECOMENDACIÓN: Implementar login dual en AuthService       ║
║                                                             ║
║  Al primer login, si no hay passwordHash en MongoDB,        ║
║  intentar contra Firebase Auth. Si funciona, guardar        ║
║  el hash bcrypt en MongoDB para futuros logins.             ║
║                                                             ║
║  Ver el código comentado arriba para la implementación.     ║
╚══════════════════════════════════════════════════════════════╝
    `);
  }

  // Opción: generar passwords temporales para usuarios sin hash
  const GENERATE_TEMP_PASSWORDS = process.argv.includes('--generate-temp');

  if (GENERATE_TEMP_PASSWORDS && withoutHash.length > 0) {
    console.log('\n🔑 Generando passwords temporales...');
    for (const u of withoutHash) {
      const tempPassword = `Arena${Math.random().toString(36).slice(2, 8)}!`;
      const hash = await bcrypt.hash(tempPassword, 10);
      await db.collection('users').updateOne(
        { _id: u._id },
        { $set: { passwordHash: hash, mustChangePassword: true } },
      );
      console.log(`  ${u.email} → ${tempPassword}`);
    }
    console.log('\n⚠️  Enviar estos passwords temporales a los usuarios');
  }

  await client.close();
}

main().catch(console.error);
