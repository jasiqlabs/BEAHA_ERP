// Run only through dev:qa:api on a synthetic, disposable local database.
import {prepareLocalQa,localOtpFetch} from './local-otp-transport.mjs';
if(!process.stdout.isTTY)throw new Error('Use an interactive local QA terminal; do not redirect test codes into logs.');
const {allowed,providerEnv}=prepareLocalQa(process.env);
Object.assign(process.env,providerEnv);
globalThis.fetch=localOtpFetch(allowed,({suffix,code})=>process.stdout.write('\nLOCAL QA ONLY | account ending '+suffix+' | verification code '+code+'\n'));
process.stdout.write('Local OTP QA: no paid provider HTTP calls. Synthetic accounts only.\n');
await import('../dist/bootstrap/main.js');
