import type { RuntimeMessage } from '../shared/types';

function setTabBadge(tabId: number, active: boolean, configured: boolean, label: string) {
  if (active) {
    chrome.action.setBadgeText({ tabId, text: label || 'ON' }).catch(() => {});
    chrome.action.setBadgeBackgroundColor({ tabId, color: '#FF3B30' }).catch(() => {});
    chrome.action.setTitle({ tabId, title: `LoopTube — Active (${label || 'ON'})` }).catch(() => {});
  } else if (configured) {
    chrome.action.setBadgeText({ tabId, text: '•' }).catch(() => {});
    chrome.action.setBadgeBackgroundColor({ tabId, color: '#4B5563' }).catch(() => {});
    chrome.action.setTitle({ tabId, title: 'LoopTube — Configured (Paused)' }).catch(() => {});
  } else {
    chrome.action.setBadgeText({ tabId, text: '' }).catch(() => {});
    chrome.action.setTitle({ tabId, title: 'LoopTube – YouTube Loop & Section Repeat' }).catch(() => {});
  }
}

chrome.runtime.onMessage.addListener((message: RuntimeMessage, sender) => {
  if (message.type === 'badgeUpdate' && sender.tab?.id !== undefined) {
    setTabBadge(sender.tab.id, message.active, message.configured, message.label);
  }
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (
    changeInfo.url &&
    !changeInfo.url.includes('youtube.com/watch') &&
    !changeInfo.url.includes('youtube.com/live/')
  ) {
    setTabBadge(tabId, false, false, '');
  }
});
