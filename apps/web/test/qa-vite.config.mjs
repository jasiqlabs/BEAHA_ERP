// Local test-only HTTPS dev server. Not used by normal build or dev:web.
import {defineConfig} from 'vite';
import {readFileSync} from 'node:fs';
if(process.env.NODE_ENV!=='test'||process.env.BEAHA_LOCAL_QA!=='1'||!process.env.BEAHA_QA_TLS_CERT||!process.env.BEAHA_QA_TLS_KEY)throw new Error('Configure the local QA HTTPS certificate and explicitly opt in.');
export default defineConfig({server:{host:'127.0.0.1',port:5173,strictPort:true,https:{cert:readFileSync(process.env.BEAHA_QA_TLS_CERT),key:readFileSync(process.env.BEAHA_QA_TLS_KEY)},proxy:{'/api':{target:'http://127.0.0.1:3000',changeOrigin:false}}}});
