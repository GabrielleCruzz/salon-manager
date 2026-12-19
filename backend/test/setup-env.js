import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';

process.env.NODE_ENV = 'test';
dotenv.config({
    path: fileURLToPath(new URL('../.env.test', import.meta.url)),
    quiet: true
});
process.env.JWT_SECRET_KEY ??= 'salon-manager-integration-test-secret';
