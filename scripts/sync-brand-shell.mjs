import {readFileSync, writeFileSync} from 'node:fs';

const read = name => readFileSync(new URL('../'+name+'.html',import.meta.url), 'utf8');
const current = read('index');
const top = current.match(/<nav class="site-nav"[^>]*>[\s\S]+?<\/nav>/)?.[0];
const bottom = current.match(/<footer class="public-footer district-footer">[\s\S]+?<\/footer>/)?.[0];
if(!top || !bottom) throw new Error('Homepage brand shell not found');
const policies=['privacy','terms','cookies','accessibility','corrections'];
export const interior=['activities','submit-event','submit-listing','for-organisations',...policies];
const css='<link rel="stylesheet" href="/brand-shell.css?v=20261210">';
const note='<p class="aw-directory-note">“Source checked” does not mean a provider has been inspected, accredited or endorsed. Always confirm suitability, safeguarding, times, availability and prices directly with the provider.</p>';

function scoped(fragment,id){
 return fragment.replaceAll('href="#','href="/#').replace(`href="/${id}"`, `href="/${id}" aria-current="page"`);
}
export function applyShell(html,id){
 const theme=policies.includes(id)?'aw-policy':id.startsWith('submit-')?'aw-form':id==='activities'?'aw-directory':'aw-organisations';
 const topHTML=scoped(top,id).replace('<nav class="site-nav"','<nav class="site-nav aw-interior-nav"')
  .replace('class="wordmark" href="/"','class="wordmark" href="/" aria-label="Ask Wakefield home"');
 const footerHTML=scoped(bottom,id)
  .replace(/\n    <div><p>Hero:[\s\S]+?<\/p><\/div>/,id==='activities'?'\n    '+note:'');
 if(footerHTML.includes('Hero:'))throw new Error('Homepage photo credit leaked onto '+id);
 const change=(source,regex,value)=>{if(!regex.test(source))throw new Error('Missing shell marker on '+id);return source.replace(regex,()=>value);};
 if(html.includes('<!-- aw-site-nav:start -->')){
  html=change(html,/<!-- aw-site-nav:start -->[\s\S]*?<!-- aw-site-nav:end -->/,'<!-- aw-site-nav:start -->\n'+topHTML+'\n<!-- aw-site-nav:end -->');
  return change(html,/<!-- aw-site-footer:start -->[\s\S]*?<!-- aw-site-footer:end -->/,'<!-- aw-site-footer:start -->\n'+footerHTML+'\n<!-- aw-site-footer:end -->');
 }
 const navRegex=id==='activities'?/<nav class="site-nav"[^>]*>[\s\S]+?<\/nav>/ : id==='for-organisations'?/<div class="top">[\s\S]+?<\/div>/ : /<header\b[^>]*>[\s\S]+?<\/header>/;
 html=change(html,navRegex,'<!-- aw-site-nav:start -->\n'+topHTML+'\n<!-- aw-site-nav:end -->');
 html=change(html,/<footer\b[^>]*>[\s\S]+?<\/footer>/,'<!-- aw-site-footer:start -->\n'+footerHTML+'\n<!-- aw-site-footer:end -->');
 // CSS uses the homepage's system fonts, so the old font downloads aren't needed.
 html=html.replace(/^[ \t]*<link[^>]*href="https:\/\/fonts\.(?:googleapis|gstatic)\.com[^"]*"[^>]*>\s*/gm,'');
 html=html.replace('</head>',css+'\n</head>').replace('<body>',`<body class="aw-interior ${theme}">`);
 if(id!=='activities'){
  html=html.replace('<!-- aw-site-nav:start -->','<a class="aw-skip" href="#page-content">Skip to main content</a>\n<!-- aw-site-nav:start -->');
  if(id==='submit-event')html=html.replace('<div class="page-wrap">','<div class="page-wrap" id="page-content" role="main">');
  else html=html.replace(/<main(?=[\s>])/,'<main id="page-content"');
 }
 if(id==='submit-listing')html=html.replace('<div id="formState">','<a class="aw-context-link" href="/activities">← Back to activities</a>\n  <div id="formState">');
 return html;
}
if(process.argv[1] && new URL(import.meta.url).pathname===process.argv[1])for(const id of interior){
 const before=read(id),after=applyShell(before,id);
 if(before!==after)writeFileSync(new URL('../'+id+'.html',import.meta.url),after);
}
