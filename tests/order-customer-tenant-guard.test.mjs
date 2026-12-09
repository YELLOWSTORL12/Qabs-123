import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

test('SQLite order/customer tenant integrity', () => {
  execFileSync('python3', [fileURLToPath(new URL('./test_order_customer_tenant_guard.py', import.meta.url))], { stdio: 'pipe' });
});
