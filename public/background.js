// background.js

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!msg || !msg.action) {
        sendResponse({ error: 'no action' });
        return true;
    }

    if (msg.action === "searchKeyword") {
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            const tab = tabs && tabs[0];
            if (!tab || !tab.id) {
                sendResponse({ error: 'no active tab' });
                return;
            }

            chrome.tabs.sendMessage(
                tab.id,
                { action: "searchKeyword", keyword: msg.keyword },
                (response) => {
                    // If an error occurred (e.g., page not accessible), response may be undefined
                    if (chrome.runtime.lastError) {
                        sendResponse({ error: chrome.runtime.lastError.message });
                    } else {
                        sendResponse(response || { error: 'no response from content script' });
                    }
                }
            );
        });
        return true; // keep channel open for async response
    }

    // other actions can be handled here
    sendResponse({ error: 'unsupported action' });
    return true;
});
