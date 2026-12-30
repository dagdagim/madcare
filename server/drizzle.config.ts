import { defineConfig } from 'drizzle-kit';

// Used only to write new migration files. The server applies them when it starts.
export default defineConfig({ dialect: 'postgresql', schema: './src/db/schema.ts', out: './drizzle', casing: 'snake_case' });
