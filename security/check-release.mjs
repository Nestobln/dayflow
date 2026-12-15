import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const html=readFileSync('index.html','utf8');
const scripts=[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
for(const m of scripts)if(!/\bsrc=/.test(m[1]))new Function(m[2]);
assert.ok(!/sb_secret_[\w-]{15,}|AIza[\w-]{30,}/.test(html),'secret pattern in frontend');
assert.ok(html.includes('id="assistantPrivate" type="checkbox" checked'));
assert.ok(html.includes("if(A('assistantPrivate').checked||g!==gen||!d.open)"));
assert.ok(html.includes("if(!test&&!confirm('Diesen Text"));
assert.ok(html.includes('Mindestens 12 Zeichen'));
assert.ok(html.includes('client.auth.mfa.verify'));
if(process.argv.includes('--built')){
 const output=readFileSync('dist/index.html','utf8');
 assert.ok(!output.includes('id="df43Gate"')&&!output.includes('src="./boot.mjs"'),'Mandatory vault must not block startup');
 assert.ok(output.includes('./recover-v44.html'),'Optional recovery link missing');
 assert.ok(output.includes('src="./workspace-v46.js"'),'Account workspace unavailable');
 assert.ok(!/\blocalStorage\b/.test(output),'Unscoped native storage in app HTML');
 new Function(readFileSync('dist/workspace-v46.js','utf8'));
 const csp=output.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)?.[1];
 assert.ok(csp&&csp.includes("script-src-attr 'none'")&&csp.includes("object-src 'none'"));
 const rule=csp.split('; ').find(x=>x.startsWith('script-src '));
 assert.ok(!rule.includes('unsafe-inline')&&!rule.includes('unsafe-eval'));
 for(const m of output.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi))if(!/\bsrc=/.test(m[1]))assert.ok(rule.includes("'sha256-"+createHash('sha256').update(m[2]).digest('base64')+"'"));
 assert.ok(!output.includes('cdn.jsdelivr.net'));
 for(const a of JSON.parse(readFileSync('dist/vendor-integrity.json','utf8')))assert.equal('sha384-'+createHash('sha384').update(readFileSync('dist/vendor/'+a.file)).digest('base64'),a.integrity);
 new Function(readFileSync('dist/sw.js','utf8'));
}
console.log('Static security checks passed.');
