import {build} from 'esbuild';
import {mkdir,rm,copyFile,readFile,writeFile,readdir} from 'node:fs/promises';
const files=['index.html','sso.html','app.js','native-auth-config.js','scores.js','score-chart.js','curriculum.js','admin.js','notices.js','release-shell.js','release-content.js','release-plans.js','release-goals.js','release-compass.js','compass-engine.js','compass-rules.js','compass-rules-2027.js','compass-reference.js','compass-consult.js','compass-find.js','compass-outlook.js','compass-keep.js','result-view.js','release-find.js','susi-consult.js','susi-units.js','school-search.js','program-card.js','release-susi.js','release-profile.js','release-contact.js','release-members.js','release-access.js','release-data.js','release-admin.js','release-results-import.js','admissions-csv.js','release-materials.js','release-management.js','release-calendar.js','release-home.js','release-briefings.js','release-univ-admin.js','release-runtime.js','release.css','draft-guard.js','navigation.js','icheong-one-id.js','icheong-one-id.css','icheong-sso.js','edu-sso.js','manifest.webmanifest','sw.js','support.html','terms.html','offline.html'];
await rm('dist',{recursive:true,force:true});await mkdir('dist/assets',{recursive:true});
for(const file of files)await copyFile(file,'dist/'+file);
for(const file of await readdir('assets'))await copyFile('assets/'+file,'dist/assets/'+file);
// Bundle the exact existing SDK locally. No arbitrary remote server.url WebView.
await build({stdin:{contents:"export {createClient} from '@supabase/supabase-js';",resolveDir:process.cwd(),sourcefile:'sdk-entry.js'},outfile:'dist/assets/supabase-sdk.js',bundle:true,format:'esm',platform:'browser',target:'es2022',minify:true});
for(const entry of ['app.js','edu-sso.js']){let code=await readFile('dist/'+entry,'utf8');code=code.replace('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.50.0/+esm','./assets/supabase-sdk.js');await writeFile('dist/'+entry,code);}
const html=await readFile('dist/index.html','utf8');if(!html.includes('id="privacy-notice"'))throw Error('Privacy notice missing');
console.log('Built static app with local SDK. No SQL, tests, credentials or fixture data copied.');
