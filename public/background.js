// Background service worker for Sider AI extension
console.log('Sider AI background service worker loaded');

// Handle extension icon click - open popup window
chrome.action.onClicked.addListener(() => {
    chrome.windows.create({
        url: chrome.runtime.getURL('popup.html'),
        type: 'popup',
        width: 380,
        height: 600
    });
});

// Listen for messages from content script
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    console.log('Background received message:', request);

    if (request.action === 'openSidePanel') {
        // Store the data to be processed
        chrome.storage.local.set({
            pendingAction: {
                text: request.text,
                actionType: request.actionType
            }
        }, () => {
            // Open popup in a new window
            chrome.windows.create({
                url: chrome.runtime.getURL('popup.html'),
                type: 'popup',
                width: 380,
                height: 600
            });
        });
        sendResponse({ success: true });
    }

    return true; // Keep message channel open for async response
});

// Handle installation
chrome.runtime.onInstalled.addListener(() => {
    console.log('Sider AI extension installed');

    // Create context menu items
    chrome.contextMenus.create({
        id: 'sider-ai-parent',
        title: 'Sider AI',
        contexts: ['selection']
    });

    chrome.contextMenus.create({
        id: 'sider-ai-explain',
        parentId: 'sider-ai-parent',
        title: 'Explain with Sider AI',
        contexts: ['selection']
    });

    chrome.contextMenus.create({
        id: 'sider-ai-expand',
        parentId: 'sider-ai-parent',
        title: 'Expand with Sider AI',
        contexts: ['selection']
    });

    chrome.contextMenus.create({
        id: 'sider-ai-ask',
        parentId: 'sider-ai-parent',
        title: 'Ask Sider AI',
        contexts: ['selection']
    });
});

// Handle context menu clicks
chrome.contextMenus.onClicked.addListener((info, tab) => {
    if (info.menuItemId.startsWith('sider-ai-')) {
        const selectedText = info.selectionText;
        let actionType = '';

        if (info.menuItemId === 'sider-ai-explain') {
            actionType = 'explain';
        } else if (info.menuItemId === 'sider-ai-expand') {
            actionType = 'expand';
        } else if (info.menuItemId === 'sider-ai-ask') {
            actionType = 'ask';
        }

        // Send message to the active tab
        if (tab && tab.id) {
            chrome.tabs.sendMessage(tab.id, {
                action: 'siderContextAction',
                actionType: actionType,
                text: selectedText
            }).catch(err => {
                console.error('Could not send message to tab:', err);
                // Fallback: Try to inject script if it's not running? 
                // For now, just logging the error. The user might be on a restricted page (like chrome://)
            });
        }
    }
});
