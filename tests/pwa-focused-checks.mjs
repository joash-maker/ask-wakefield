// Focused checks for the PWA fixes.
// These exercise the decision logic; they do not run in a browser or on a device.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');

// 1. Offline check is before state changes
const sendStart = index.indexOf('function sendMessage(override)');
const offlineCheck = index.indexOf('if (!navigator.onLine)', sendStart);
const isSendingSet = index.indexOf('isSending = true', sendStart);
const historyPush = index.indexOf("chatHistory.push({ role: 'user'", sendStart);
const thinking = index.indexOf('Thinking...', sendStart);
assert.ok(offlineCheck > sendStart, 'offline check present in sendMessage');
assert.ok(offlineCheck < isSendingSet, 'offline check before isSending = true');
assert.ok(offlineCheck < historyPush, 'offline check before chatHistory push');
assert.ok(offlineCheck < thinking, 'offline check before Thinking bubble');

// 2. Cache cleanup only touches our prefix
assert.match(sw, /key\.startsWith\('ask-wakefield-shell-'\)/);
assert.doesNotMatch(sw, /keys\.filter\(\(key\) => key !== CACHE_NAME\)/);

// 3. API and non-GET still bypassed
assert.match(sw, /if \(req\.method !== 'GET'\) return;/);
assert.match(sw, /url\.pathname\.startsWith\('\/api\/'\)\) return;/);

// 4. Notice positioning is adjustable
assert.match(index, /--pwa-notice-bottom/);

// 5. Directly exercise the install handler actually shipped in the HTML.
const pwaScript = [...index.matchAll(/<script>([\s\S]*?)<\/script>/g)]
  .map(m => m[1]).find(body => body.includes("var deferredPrompt = null;"));
assert.ok(pwaScript);
function installScenario({ios=false, standalone=false, embedded=false}={}) {
  const listeners = {};
  const el = (hidden = false) => ({
    hidden, style:{}, dataset:{}, attrs:{},
    addEventListener(name,callback){this[name]=callback;},
    setAttribute(name,value){this.attrs[name]=value;},
    removeAttribute(name){delete this.attrs[name];},
  });
  const notice=el(), install=el(true), help=el(true), dismiss=el();
  const navigator={onLine:true,userAgent:ios?'iPhone Safari':'Chrome'};
  const window={navigator, matchMedia:()=>({matches:standalone}),addEventListener(name,fn){listeners[name]=fn;}};
  const document={
    documentElement:{classList:{contains:()=>embedded}},
    getElementById:id=>({pwaNotice:notice,pwaInstallMenu:install,pwaInstallHelp:help,pwaDismissOffline:dismiss})[id],
  };
  vm.runInNewContext(pwaScript,{window,navigator,document,closeChatControls(){}});
  return {listeners,notice,install,help,navigator};
}
const chrome = installScenario();
let promptCount=0, prevented=false;
assert.equal(chrome.install.hidden,true);
chrome.listeners.beforeinstallprompt({preventDefault(){prevented=true;},prompt(){promptCount++;return Promise.resolve();}});
assert.equal(prevented,true);
assert.equal(chrome.install.hidden,false);
assert.notEqual(chrome.notice.style.display,'block');
assert.equal(promptCount,0,'Do not prompt until the user clicks');
chrome.install.click();
assert.equal(promptCount,1);
chrome.listeners.appinstalled();
assert.equal(chrome.install.hidden,true);
const safari=installScenario({ios:true});
assert.equal(safari.install.hidden,false);
assert.equal(safari.help.hidden,true);
safari.install.click();
assert.equal(safari.help.hidden,false);
assert.equal(safari.install.attrs['aria-expanded'],'true');
assert.notEqual(safari.notice.style.display,'block');
safari.navigator.onLine=false;
safari.listeners.offline();
assert.equal(safari.install.hidden,true);
assert.equal(safari.notice.dataset.kind,'offline');
assert.equal(safari.notice.style.display,'block');
safari.navigator.onLine=true;
safari.listeners.online();
assert.equal(safari.install.hidden,false);
assert.equal(safari.notice.style.display,'none');
assert.equal(installScenario({ios:true,standalone:true}).install.hidden,true);
assert.equal(installScenario({ios:true,embedded:true}).install.hidden,true);

// 6. Simulated offline send decision (extracted logic)
function decideSend({ text, isSending, onLine }) {
  if (!text || isSending) return 'ignore';
  if (!onLine) return 'offline-notice-only';
  return 'send';
}
assert.equal(decideSend({ text: 'bins', isSending: false, onLine: false }), 'offline-notice-only');
assert.equal(decideSend({ text: 'bins', isSending: false, onLine: true }), 'send');
assert.equal(decideSend({ text: '', isSending: false, onLine: false }), 'ignore');

// 7. Simulated cache filter
function cachesToDelete(keys, current) {
  return keys.filter((key) => key.startsWith('ask-wakefield-shell-') && key !== current);
}
const current = 'ask-wakefield-shell-v1';
const keys = ['ask-wakefield-shell-v0', 'other-app-cache', 'ask-wakefield-shell-v1', 'analytics'];
assert.deepEqual(cachesToDelete(keys, current), ['ask-wakefield-shell-v0']);

console.log('pwa-focused-checks: all passed');
