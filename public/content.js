// content.js

// Helper: normalize whitespace and remove excessive newlines
function normalizeText(s) {
    return s.replace(/\u00A0/g, ' ').replace(/\s+/g, ' ').trim();
}

// Extract sentences / paragraphs containing the keyword and include small context window
function extractRelatedContent(keyword) {
    if (!keyword) return '';

    const bodyText = document.body.innerText || '';
    const text = normalizeText(bodyText);
    if (!text) return '';

    // Split into paragraphs first (a bit more meaningful than single sentences on many pages)
    const paragraphs = text.split(/\n{1,}|\r\n{1,}|(?<=\.)\s{2,}/).map(p => p.trim()).filter(Boolean);

    const k = keyword.toLowerCase();

    // Find paragraphs containing keyword (simple substring match)
    const matches = [];
    for (let i = 0; i < paragraphs.length; i++) {
        const p = paragraphs[i];
        if (p.toLowerCase().includes(k)) {
            // include prev and next paragraph as light context if available
            const contextParts = [];
            if (i - 1 >= 0) contextParts.push(paragraphs[i - 1]);
            contextParts.push(p);
            if (i + 1 < paragraphs.length) contextParts.push(paragraphs[i + 1]);
            matches.push(contextParts.join('\n\n'));
        }
    }

    // Fallback: if no paragraph matches, try sentence-level matching
    if (matches.length === 0) {
        const sentences = text.split(/(?<=[.?!])\s+/);
        for (const s of sentences) {
            if (s.toLowerCase().includes(k)) {
                matches.push(s);
            }
        }
    }

    // Join matches, dedupe a bit, and limit to ~20k chars to avoid huge payloads
    let joined = Array.from(new Set(matches)).join('\n\n---\n\n');
    const limit = 20000;
    if (joined.length > limit) joined = joined.substring(0, limit) + '... [truncated]';

    return joined;
}

// Message listener from popup or background
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (!request || !request.action) {
        sendResponse({ error: 'No action specified' });
        return true;
    }

    if (request.action === "getPageContent") {
        const content = normalizeText(document.body.innerText || '');
        sendResponse({ content });
        return true;
    }

    if (request.action === "searchKeyword") {
        try {
            const keyword = request.keyword || '';
            const result = extractRelatedContent(keyword);
            sendResponse({ result });
        } catch (err) {
            sendResponse({ error: err.message || 'extract error' });
        }
        return true;
    }

    // default
    sendResponse({ error: 'unknown action' });
    return true;
});

// Floating button feature

// API Configuration (same as popup.js)
const GROQ_API_KEY = 'test_key';
const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';

// State - Load from localStorage on initialization
let conversationHistory = JSON.parse(localStorage.getItem('siderConversationHistory') || '[]');
let pageContent = '';

// Inject floating icon
function injectFloatingIcon() {
    // Check if icon already exists to avoid duplicates
    if (document.getElementById('sider-ai-floating-icon')) {
        return;
    }
    
    const icon = document.createElement('div');
    icon.id = 'sider-ai-floating-icon';
    icon.innerHTML = `
        <div style="width:100%;height:100%;border-radius:8px;background: linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%);display:flex;align-items:center;justify-content:center;">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                <path d="M12 4L16 8H14V12H16L12 16L8 12H10V8H8L12 4Z" fill="white"/>
            </svg>
        </div>
    `;
    document.body.appendChild(icon);
    icon.addEventListener('click', togglePanel);
    
    // Check if panel should be open from previous state
    const panelState = localStorage.getItem('siderPanelOpen');
    if (panelState === 'true') {
        // Wait a bit for page to settle, then open panel
        setTimeout(() => {
            togglePanel();
        }, 500);
    }
}

// Add a Clear Chat button to the panel header
function injectPanel() {
    const panel = document.createElement('div');
    panel.id = 'sider-ai-panel';
    panel.innerHTML = `
        <div class="sider-panel-header">
            <div class="sider-header-content">
                <div class="sider-icon">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                        <path d="M12 4L16 8H14V12H16L12 16L8 12H10V8H8L12 4Z" fill="white"/>
                    </svg>
                </div>
                <div class="sider-title">
                    <h3>Sider AI</h3>
                    <p>Your AI Assistant</p>
                </div>
            </div>
            <div class="sider-header-actions">
                <button class="sider-clear-chat-btn" id="sider-clear-chat-btn" title="Clear Chat">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                    </svg>
                </button>
                <button class="sider-theme-toggle" id="sider-theme-toggle">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>
                    </svg>
                </button>
                <button class="sider-close-btn" id="sider-close-btn">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <line x1="18" y1="6" x2="6" y2="18"></line>
                        <line x1="6" y1="6" x2="18" y2="18"></line>
                    </svg>
                </button>
            </div>
        </div>
        <div class="sider-messages" id="sider-messages">
            <div class="sider-welcome">
                <div class="sider-welcome-icon">
                    <svg width="32" height="32" viewBox="0 0 24 24" fill="none">
                        <path d="M12 4L16 8H14V12H16L12 16L8 12H10V8H8L12 4Z" fill="white"/>
                    </svg>
                </div>
                <h2>Hi, I'm Sider AI</h2>
                <p>I can help you explain, expand, or answer questions about any text. How can I assist you today?</p>
            </div>
        </div>
        <div class="sider-input-container">
            <div class="sider-quick-actions" id="sider-quick-actions">
                <div class="sider-quick-action" data-prompt="Summarize this for me">✨ Summarize</div>
                <div class="sider-quick-action" data-prompt="Explain this in simple terms">💡 Explain</div>
                <div class="sider-quick-action" data-prompt="Translate to English">🌐 Translate</div>
                <div class="sider-quick-action" id="sider-property-btn">🏠 Property</div>
            </div>
            <div class="sider-input-wrapper">
                <textarea id="sider-input" placeholder="Ask me anything..." rows="1"></textarea>
                <button class="sider-send-btn" id="sider-send-btn">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z" />
                    </svg>
                </button>
            </div>
        </div>
    `;
    document.body.appendChild(panel);

    // Setup event listeners
    setupPanelEventListeners();
    setupChatLogic();
    
    // If there's existing conversation, restore it
    if (conversationHistory.length > 0) {
        setTimeout(() => {
            restoreChatHistory();
        }, 100);
    }
}

// Update panel restoration to load conversation history
function restoreChatHistory() {
    const messagesContainer = document.getElementById('sider-messages');
    if (!messagesContainer) return;
    
    // Clear existing messages except welcome
    const existingMessages = messagesContainer.querySelectorAll('.sider-message');
    existingMessages.forEach(msg => {
        if (!msg.classList.contains('sider-welcome')) {
            msg.remove();
        }
    });
    
    // Remove welcome message if there's conversation history
    if (conversationHistory.length > 0) {
        const welcome = document.querySelector('.sider-welcome');
        if (welcome) welcome.remove();
    }
    
    // Restore all messages from history
    conversationHistory.forEach(msg => {
        addMessage(msg.role, msg.content);
    });
}

// Toggle panel visibility
function togglePanel() {
    const panel = document.getElementById('sider-ai-panel');
    
    if (panel) {
        const isOpening = !panel.classList.contains('sider-panel-open');
        panel.classList.toggle('sider-panel-open');
        
        // Store panel state
        localStorage.setItem('siderPanelOpen', isOpening ? 'true' : 'false');
        
        // Show/hide floating icon
        const floatingIcon = document.getElementById('sider-ai-floating-icon');
        if (floatingIcon) {
            floatingIcon.style.display = isOpening ? 'none' : 'block';
        }
    } else {
        injectPanel();
        setTimeout(() => {
            const newPanel = document.getElementById('sider-ai-panel');
            if (newPanel) {
                newPanel.classList.add('sider-panel-open');
                localStorage.setItem('siderPanelOpen', 'true');
                
                // Hide floating icon
                const floatingIcon = document.getElementById('sider-ai-floating-icon');
                if (floatingIcon) {
                    floatingIcon.style.display = 'none';
                }
            }
        }, 10);
    }
}

// Update setupPanelEventListeners to handle clear chat button
function setupPanelEventListeners() {
    const closeBtn = document.getElementById('sider-close-btn');
    const themeToggle = document.getElementById('sider-theme-toggle');
    const clearChatBtn = document.getElementById('sider-clear-chat-btn');
    const input = document.getElementById('sider-input');
    const sendBtn = document.getElementById('sider-send-btn');
    const quickActions = document.querySelectorAll('.sider-quick-action');

    if (closeBtn) closeBtn.addEventListener('click', () => {
        document.getElementById('sider-ai-panel').classList.remove('sider-panel-open');
        
        // Show floating icon
        const floatingIcon = document.getElementById('sider-ai-floating-icon');
        if (floatingIcon) floatingIcon.style.display = 'block';
        
        // Update panel state and clear temporary state
        localStorage.setItem('siderPanelOpen', 'false');
        localStorage.removeItem('siderPanelState');
    });

    if (clearChatBtn) clearChatBtn.addEventListener('click', () => {
        if (confirm('Are you sure you want to clear the chat history?')) {
            clearConversationHistory();
            
            // Clear the messages container
            const messagesContainer = document.getElementById('sider-messages');
            if (messagesContainer) {
                // Remove all messages
                messagesContainer.innerHTML = '';
                
                // Add back the welcome message
                const welcomeDiv = document.createElement('div');
                welcomeDiv.className = 'sider-welcome';
                welcomeDiv.innerHTML = `
                    <div class="sider-welcome-icon">
                        <svg width="32" height="32" viewBox="0 0 24 24" fill="none">
                            <path d="M12 4L16 8H14V12H16L12 16L8 12H10V8H8L12 4Z" fill="white"/>
                        </svg>
                    </div>
                    <h2>Hi, I'm Sider AI</h2>
                    <p>I can help you explain, expand, or answer questions about any text. How can I assist you today?</p>
                `;
                messagesContainer.appendChild(welcomeDiv);
            }
        }
    });

    if (themeToggle) themeToggle.addEventListener('click', () => {
        document.body.classList.toggle('sider-dark-mode');
    });

    if (input) {
        input.addEventListener('input', () => {
            input.style.height = 'auto';
            input.style.height = Math.min(input.scrollHeight, 120) + 'px';
        });
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendMessage();
            }
        });
    }

    if (sendBtn) sendBtn.addEventListener('click', sendMessage);

    quickActions.forEach(action => {
        if (action.id === 'sider-property-btn') return;
        action.addEventListener('click', () => {
            const prompt = action.dataset.prompt;
            if (input) input.value = prompt;
            sendMessage();
        });
    });

    const propertyBtn = document.getElementById('sider-property-btn');
    if (propertyBtn) propertyBtn.addEventListener('click', handlePropertyClick);
}

// Setup chat logic (adapted from popup.js)
function setupChatLogic() {
    // Get page content directly
    pageContent = normalizeText(document.body.innerText || '');
}

// UI helpers
function addMessage(role, content) {
    const messagesContainer = document.getElementById('sider-messages');
    if (!messagesContainer) return;
    const messageDiv = document.createElement('div');
    messageDiv.className = `sider-message sider-message-${role}`;

    const messageContent = document.createElement('div');
    messageContent.className = 'sider-message-content';

    const bubble = document.createElement('div');
    bubble.className = 'sider-message-bubble';
    bubble.textContent = content;

    messageContent.appendChild(bubble);

    if (role === 'assistant') {
        const actions = document.createElement('div');
        actions.className = 'sider-message-actions';

        const copyBtn = document.createElement('button');
        copyBtn.className = 'sider-copy-btn';
        copyBtn.textContent = '📋 Copy';
        copyBtn.addEventListener('click', () => {
            navigator.clipboard.writeText(content).then(() => {
                copyBtn.textContent = '✓ Copied';
                setTimeout(() => copyBtn.textContent = '📋 Copy', 2000);
            });
        });

        actions.appendChild(copyBtn);
        messageContent.appendChild(actions);
    }

    messageDiv.appendChild(messageContent);
    messagesContainer.appendChild(messageDiv);
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

function addLoadingMessage() {
    const messagesContainer = document.getElementById('sider-messages');
    if (!messagesContainer) return null;
    const loadingDiv = document.createElement('div');
    const loadingId = 'loading-' + Date.now();
    loadingDiv.id = loadingId;
    loadingDiv.className = 'sider-message sider-message-assistant';

    const messageContent = document.createElement('div');
    messageContent.className = 'sider-message-content';

    const bubble = document.createElement('div');
    bubble.className = 'sider-message-bubble';
    bubble.innerHTML = `
        <div class="sider-loading">
            <div class="sider-loading-dot"></div>
            <div class="sider-loading-dot"></div>
            <div class="sider-loading-dot"></div>
        </div>
    `;
    messageContent.appendChild(bubble);
    loadingDiv.appendChild(messageContent);
    messagesContainer.appendChild(loadingDiv);
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
    return loadingId;
}

function removeLoadingMessage(loadingId) {
    if (!loadingId) return;
    const loadingDiv = document.getElementById(loadingId);
    if (loadingDiv) loadingDiv.remove();
}

// Save conversation history to localStorage
function saveConversationHistory() {
    localStorage.setItem('siderConversationHistory', JSON.stringify(conversationHistory));
}

// Clear conversation history
function clearConversationHistory() {
    conversationHistory = [];
    localStorage.removeItem('siderConversationHistory');
}

// Update the sendMessage function to save history
async function sendMessage() {
    const input = document.getElementById('sider-input');
    const sendBtn = document.getElementById('sider-send-btn');
    if (!input) return;
    const message = input.value.trim();

    if (!message) {
        input.focus();
        return;
    }

    // Disable input
    input.disabled = true;
    if (sendBtn) sendBtn.disabled = true;

    // Clear welcome
    const welcome = document.querySelector('.sider-welcome');
    if (welcome) welcome.remove();

    // Add user message
    addMessage('user', message);
    input.value = '';
    input.style.height = 'auto';

    // Show loading
    const loadingId = addLoadingMessage();

    try {
        // Update page content dynamically
        pageContent = normalizeText(document.documentElement.innerText || '');

        let systemContent = 'You are Sider AI. Your task is to assist the user with the content of the current web page. ';
        systemContent += 'Rules: 1. You must ONLY answer questions or perform tasks directly related to the provided page content or selected text. ';
        systemContent += '2. If the user asks a question unrelated to the page content, you must reply exactly: "I can only answer questions about the current page\'s content." ';
        systemContent += '3. When explaining text, be thorough but easy to understand. ';
        systemContent += '4. When expanding text, add relevant context and details based on the page content. ';

        if (pageContent) {
            const truncated = pageContent.substring(0, 15000);
            systemContent += `\n\nContext (Current Page Content):\n${truncated}`;
        }

        const userMessages = [...conversationHistory, { role: 'user', content: message }];

        const groqResp = await callGroqAPI(systemContent, userMessages);
        removeLoadingMessage(loadingId);

        if (groqResp.error) {
            addMessage('assistant', '❌ ' + groqResp.error);
        } else {
            const aiResponse = groqResp.content;
            conversationHistory.push({ role: 'user', content: message }, { role: 'assistant', content: aiResponse });
            
            // Save to localStorage after each message
            saveConversationHistory();
            
            addMessage('assistant', aiResponse);
        }
    } catch (err) {
        removeLoadingMessage(loadingId);
        addMessage('assistant', '❌ ' + (err.message || err));
    } finally {
        input.disabled = false;
        if (sendBtn) sendBtn.disabled = false;
        input.focus();
    }
}

// Groq API call
async function callGroqAPI(systemContent, userMessagesArray) {
    try {
        const resp = await fetch(GROQ_API_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${GROQ_API_KEY}`
            },
            body: JSON.stringify({
                model: 'llama-3.3-70b-versatile',
                messages: [
                    { role: 'system', content: systemContent },
                    ...userMessagesArray
                ],
                temperature: 0.7,
                max_tokens: 2048,
                top_p: 1,
                stream: false
            })
        });

        if (!resp.ok) {
            const errorData = await resp.json().catch(() => ({}));
            const msg = errorData?.error?.message || `Groq responded ${resp.status}`;
            throw new Error(msg);
        }

        const data = await resp.json();
        const aiResponse = data?.choices?.[0]?.message?.content;
        if (!aiResponse) throw new Error('Invalid response format from Groq');

        return { content: aiResponse, raw: data };
    } catch (err) {
        return { error: err.message || 'Groq error' };
    }
}

// Handle property button click
// function handlePropertyClick() {
//     // Set flag for redirect
//     localStorage.setItem('siderPropertyRedirect', 'true');
//     // Click the listing icon or its clickable parent
//     const listingIcon = document.querySelector('svg[name="listing"]');
//     if (listingIcon) {
//         const clickableParent = listingIcon.closest('button') || listingIcon.closest('a');
//         if (clickableParent) {
//             clickableParent.click();
//         } else {
//             // Dispatch click event on the SVG element
//             const clickEvent = new MouseEvent('click', {
//                 bubbles: true,
//                 cancelable: true,
//                 view: window
//             });
//             listingIcon.dispatchEvent(clickEvent);
//         }
//     }
// }



// Check for property redirect on listing page
// ... keep all the existing code above unchanged ...

// changed code 

// Handle property button click - COMPLETE VERSION
async function handlePropertyClick() {
    console.log('Property button clicked - Starting navigation flow');

    // Add user action message
    addMessage('user', '🏠 Navigate to property descriptions');

    // Clear welcome message
    const welcome = document.querySelector('.sider-welcome');
    if (welcome) welcome.remove();

    // Add loading message
    const loadingId = addLoadingMessage();

    try {
        // Check current URL
        const currentUrl = window.location.href;
        console.log('Current URL:', currentUrl);

        if (currentUrl.includes('/descriptions')) {
            // Already on descriptions page
            removeLoadingMessage(loadingId);
            addMessage('assistant', '✅ Already on property descriptions page. Content is loaded and ready for questions.');
            return;
        }

        if (currentUrl.includes('/property/v2')) {
            // On property page - navigate to descriptions
            removeLoadingMessage(loadingId);
            addMessage('assistant', '🔄 On property page. Navigating to descriptions...');
            await navigateToDescriptions();
            return;
        }

        if (currentUrl.includes('/listing')) {
            // Already on listing page - find and click property link
            removeLoadingMessage(loadingId);
            addMessage('assistant', '🔄 On listing page. Finding property link...');
            await clickPropertyLinkOnListingPage();
            return;
        }

        if (currentUrl.includes('/inbox-v2') || currentUrl.includes('/reservation')) {
            // On reservation/inbox page
            removeLoadingMessage(loadingId);
            addMessage('assistant', '🔄 Navigating to property descriptions...');

            // Set navigation state
            localStorage.setItem('siderPropertyNavigation', JSON.stringify({
                step: 'clickingListingTab',
                timestamp: Date.now()
            }));

            // Click listing tab to go to listing view
            const clicked = await clickListingTab();

            if (clicked) {
                addMessage('assistant', '✅ Listing tab clicked. Waiting for page change...');

                // Wait for URL to change to listing page
                const listingUrl = await waitForListingPage();
                if (listingUrl) {
                    console.log('Navigated to listing page:', listingUrl);

                    // Update navigation state
                    localStorage.setItem('siderPropertyNavigation', JSON.stringify({
                        step: 'onListingPage',
                        listingUrl: listingUrl,
                        timestamp: Date.now()
                    }));

                    // Now find and click the property link
                    await clickPropertyLinkOnListingPage();
                } else {
                    addMessage('assistant', '❌ Could not navigate to listing page.');
                }
            } else {
                addMessage('assistant', '❌ Could not click listing tab.');
            }
            return;
        }

        // Not on a supported page
        removeLoadingMessage(loadingId);
        addMessage('assistant', '❌ This page does not appear to be a reservation page. Please navigate to an inbox reservation first.');

    } catch (error) {
        removeLoadingMessage(loadingId);
        console.error('Error in handlePropertyClick:', error);
        addMessage('assistant', '❌ Error: ' + (error.message || 'Unknown error'));
    }
}

// Click listing tab
async function clickListingTab() {
    console.log('Clicking listing tab...');
    
    try {
        // Find listing tab/icon
        const listingIcon = document.querySelector('svg[name="listing"]');
        if (!listingIcon) {
            console.log('Listing icon not found');
            return false;
        }
        
        console.log('Found listing icon:', listingIcon);
        
        // Find clickable parent
        const clickableParent = listingIcon.closest('button') || listingIcon.closest('a');
        if (!clickableParent) {
            console.log('No clickable parent found, clicking icon directly');
            // Dispatch click event on the SVG element
            const clickEvent = new MouseEvent('click', {
                bubbles: true,
                cancelable: true,
                view: window
            }); 
            listingIcon.dispatchEvent(clickEvent);
            return true;
        }
        
        console.log('Clicking parent element:', clickableParent);
        clickableParent.click();
        return true;
        
    } catch (error) {
        console.error('Error clicking listing tab:', error);
        return false;
    }
}

// Wait for listing page to load
async function waitForListingPage() {
    console.log('Waiting for listing page...');
    
    const maxWaitTime = 5000; // 5 seconds max
    const startTime = Date.now();
    
    while (Date.now() - startTime < maxWaitTime) {
        const currentUrl = window.location.href;
        if (currentUrl.includes('/listing')) {
            console.log('Now on listing page!');
            return currentUrl;
        }
        
        // Check for listing content in the page
        const listingContent = document.querySelector('[class*="listing"], [data-testid*="listing"]');
        if (listingContent) {
            console.log('Listing content found on page');
            return window.location.href;
        }
        
        // Wait a bit
        await new Promise(resolve => setTimeout(resolve, 200));
    }
    
    console.log('Timeout waiting for listing page');
    return null;
}

// Click property link on listing page
async function clickPropertyLinkOnListingPage() {
    console.log('Looking for property link on listing page...');
    
    try {
        // Wait a bit for page to fully load
        await new Promise(resolve => setTimeout(resolve, 1500));
        
        // Find the property widget with the expand icon
        const propertyWidget = findPropertyWidget();
        if (!propertyWidget) {
            console.log('Property widget not found');
            addMessage('assistant', '❌ Could not find property link on listing page.');
            return false;
        }
        
        console.log('Found property widget:', propertyWidget);
        
        // Get the href attribute
        const href = propertyWidget.getAttribute('href');
        if (!href) {
            console.log('No href attribute found');
            addMessage('assistant', '❌ Property link has no href attribute.');
            return false;
        }
        
        console.log('Property href:', href);
        
        // Build the complete property URL
        const propertyUrl = buildPropertyUrl(href);
        if (!propertyUrl) {
            console.log('Could not build property URL');
            addMessage('assistant', '❌ Could not build property URL.');
            return false;
        }
        
        console.log('Complete property URL:', propertyUrl);
        addMessage('assistant', '✅ Found property! Navigating...');
        
        // Update navigation state
        localStorage.setItem('siderPropertyNavigation', JSON.stringify({
            step: 'navigatingToProperty',
            propertyUrl: propertyUrl,
            timestamp: Date.now()
        }));
        
        // Navigate to property page
        navigateToPropertyPage(propertyUrl);
        return true;
        
    } catch (error) {
        console.error('Error clicking property link:', error);
        addMessage('assistant', '❌ Error: ' + error.message);
        return false;
    }
}

// Find the property widget on listing page
function findPropertyWidget() {
    console.log('Searching for property widget...');
    
    // Look for the specific structure from your HTML
    const selectors = [
        'div[href*="/properties/"][data-qa="link"]',
        'div.widget-href[href*="/properties/"]',
        '.text-hover-blue[href*="/properties/"]',
        'div[class*="widget-href"][href*="/properties/"]',
        '[href*="/properties/"]' // Fallback: any element with property href
    ];
    
    for (const selector of selectors) {
        const elements = document.querySelectorAll(selector);
        console.log(`Selector "${selector}" found ${elements.length} elements`);
        
        for (const element of elements) {
            // Check if it contains the expand icon
            const hasIcon = element.querySelector('svg.fill-hover-blue[viewBox="0 0 16 16"]');
            if (hasIcon) {
                console.log('Found widget with expand icon:', element);
                return element;
            }
            
            // Also check by class names
            const classList = element.className || '';
            if (classList.includes('widget-href') && classList.includes('clickable')) {
                console.log('Found widget by class names:', element);
                return element;
            }
        }
    }
    
    // Alternative: Look for the expand icon and find its parent with href
    const expandIcons = document.querySelectorAll('svg.fill-hover-blue[viewBox="0 0 16 16"]');
    console.log('Found expand icons:', expandIcons.length);
    
    for (const icon of expandIcons) {
        // Check parents for href
        let parent = icon.parentElement;
        let depth = 0;
        
        while (parent && depth < 5) {
            const href = parent.getAttribute('href');
            if (href && href.includes('/properties/')) {
                console.log('Found parent with href via icon:', parent);
                return parent;
            }
            parent = parent.parentElement;
            depth++;
        }
    }
    
    return null;
}

// Build complete property URL from href
function buildPropertyUrl(href) {
    if (!href) return null;
    
    console.log('Building URL from href:', href);
    
    // Clean href
    let cleanHref = href.trim();
    
    // Remove query parameters
    cleanHref = cleanHref.split('?')[0];
    
    // Ensure it starts with /
    if (!cleanHref.startsWith('/')) {
        cleanHref = '/' + cleanHref;
    }
    
    // Check if it already has /property/v2
    if (cleanHref.includes('/property/v2')) {
        // Already complete
        return 'https://app.guesty.com' + cleanHref;
    }
    
    // Extract property ID
    const match = cleanHref.match(/\/properties\/([a-zA-Z0-9]+)/);
    if (!match || !match[1]) {
        console.log('Could not extract property ID from href:', cleanHref);
        return null;
    }
    
    const propertyId = match[1];
    console.log('Extracted property ID:', propertyId);
    
    // Build complete URL
    const completeUrl = `https://app.guesty.com/properties/${propertyId}/property/v2`;
    console.log('Built complete URL:', completeUrl);
    
    return completeUrl;
}

// Navigate to property page
function navigateToPropertyPage(propertyUrl) {
    console.log('Navigating to property page:', propertyUrl);
    
    // Save current conversation and panel state before navigation
    const panelState = {
        isOpen: document.getElementById('sider-ai-panel')?.classList.contains('sider-panel-open') || false,
        conversation: conversationHistory,
        timestamp: Date.now()
    };
    
    localStorage.setItem('siderPanelState', JSON.stringify(panelState));
    
    // Use chrome.tabs API for reliable navigation
    chrome.runtime.sendMessage({
        action: "navigateToUrl",
        url: propertyUrl
    }, (response) => {
        if (chrome.runtime.lastError || !response || !response.success) {
            console.log('Chrome tabs failed, using fallback');
            
            // Fallback: direct navigation
            window.location.href = propertyUrl;
        }
    });
}

// Navigate to descriptions page from property page
async function navigateToDescriptions() {
    console.log('Navigating to descriptions page...');
    addMessage('assistant', '🔄 Navigating to descriptions page...');

    try {
        // Wait for the property page to fully load
        console.log('Waiting for property page to load...');
        const pageLoaded = await waitForPropertyPageLoad();
        if (!pageLoaded) {
            console.log('Property page did not load properly');
            addMessage('assistant', '❌ Property page did not load properly.');
            return false;
        }

        // Try multiple approaches to find and expand the Marketing accordion
        const expanded = await expandMarketingAccordionWithRetry();
        if (!expanded) {
            console.log('Failed to expand Marketing accordion');
            addMessage('assistant', '❌ Could not find Marketing accordion on property page.');
            return false;
        }

        console.log('Marketing accordion expanded successfully');

        // Find and click the Descriptions link
        const clicked = await clickDescriptionsLinkWithRetry();
        if (!clicked) {
            console.log('Failed to click Descriptions link');
            addMessage('assistant', '❌ Could not find Descriptions link.');
            return false;
        }

        // Verify we're on the descriptions page
        const onDescriptionsPage = await waitForDescriptionsPage();
        if (onDescriptionsPage) {
            console.log('Successfully navigated to descriptions page!');
            addMessage('assistant', '✅ Successfully navigated to property descriptions page! You can now ask questions about this property.');
            return true;
        } else {
            console.log('Navigation to descriptions may have failed');
            addMessage('assistant', '❌ Navigation to descriptions page may have failed.');
            return false;
        }

    } catch (error) {
        console.error('Error navigating to descriptions:', error);
        addMessage('assistant', '❌ Error: ' + error.message);
        return false;
    }
}

// Wait for property page to load
async function waitForPropertyPageLoad() {
    console.log('Waiting for property page elements...');
    
    const maxWaitTime = 8000; // 8 seconds max
    const startTime = Date.now();
    const checkInterval = 500;
    
    while (Date.now() - startTime < maxWaitTime) {
        // Check for common property page elements
        const propertyElements = [
            document.querySelector('[class*="property"]'),
            document.querySelector('[data-testid*="property"]'),
            document.querySelector('.Accordion-header-4-2-702'),
            document.querySelector('svg[class*="Accordion-rotateChevron"]'),
            document.querySelector('[class*="row-wrapper"]')
        ];
        
        const foundElements = propertyElements.filter(el => el !== null);
        
        if (foundElements.length >= 2) {
            console.log(`Property page loaded with ${foundElements.length} elements found`);
            return true;
        }
        
        // Also check if page is interactive
        if (document.readyState === 'complete') {
            console.log('Document is complete, checking for content...');
            // Check for any meaningful content
            if (document.body.textContent.length > 1000) {
                console.log('Substantial content loaded');
                return true;
            }
        }
        
        console.log(`Waiting... (${Date.now() - startTime}ms elapsed)`);
        await new Promise(resolve => setTimeout(resolve, checkInterval));
    }
    
    console.log('Timeout waiting for property page to load');
    return false;
}

// Expand Marketing accordion with retry
async function expandMarketingAccordionWithRetry() {
    console.log('Looking for Marketing accordion...');
    
    const maxAttempts = 3;
    
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        console.log(`Attempt ${attempt}/${maxAttempts} to expand Marketing accordion...`);
        
        // Try multiple approaches in sequence
        const approaches = [
            findMarketingAccordionBySpecificClass,
            findMarketingAccordionByChevron,
            findMarketingAccordionByTextContent,
            findMarketingAccordionByAccordionStructure
        ];
        
        for (const approach of approaches) {
            try {
                const marketingHeader = approach();
                if (marketingHeader) {
                    console.log(`Found Marketing accordion using ${approach.name}`);
                    
                    // Expand the accordion
                    const expanded = await expandAccordion(marketingHeader);
                    if (expanded) {
                        console.log('Marketing accordion expanded successfully');
                        return true;
                    }
                }
            } catch (error) {
                console.log(`Approach ${approach.name} failed:`, error.message);
            }
        }
        
        // If not found, wait and try again
        if (attempt < maxAttempts) {
            console.log(`Waiting 1 second before retry ${attempt + 1}...`);
            await new Promise(resolve => setTimeout(resolve, 1000));
        }
    }
    
    console.log('Failed to find and expand Marketing accordion after all attempts');
    return false;
}

// Different approaches to find Marketing accordion
function findMarketingAccordionBySpecificClass() {
    console.log('Looking for specific accordion class...');
    const accordionHeaders = document.querySelectorAll('.Accordion-header-4-2-702');
    for (const header of accordionHeaders) {
        if (header.textContent.trim().includes('Marketing')) {
            console.log('Found by specific class');
            return header;
        }
    }
    return null;
}

function findMarketingAccordionByChevron() {
    console.log('Looking via chevron SVG elements...');
    const chevronElements = document.querySelectorAll('svg[class*="Accordion-rotateChevron"], svg[class*="chevron"]');
    console.log(`Found ${chevronElements.length} chevron elements`);
    
    for (const chevron of chevronElements) {
        // Check parent hierarchy for Marketing text
        let element = chevron;
        for (let i = 0; i < 5; i++) {
            element = element.parentElement;
            if (!element) break;
            
            const text = element.textContent.trim();
            if (text.includes('Marketing')) {
                console.log('Found via chevron parent');
                return element;
            }
        }
    }
    return null;
}

function findMarketingAccordionByTextContent() {
    console.log('Looking for Marketing text in elements...');
    
    // Look for elements containing "Marketing"
    const potentialElements = [];
    
    // Get all elements with text
    const walker = document.createTreeWalker(
        document.body,
        NodeFilter.SHOW_TEXT,
        null,
        false
    );
    
    let node;
    while (node = walker.nextNode()) {
        if (node.textContent.includes('Marketing')) {
            const parent = node.parentElement;
            if (parent && !potentialElements.includes(parent)) {
                potentialElements.push(parent);
            }
        }
    }
    
    // Find the most likely accordion header
    for (const element of potentialElements) {
        // Check if it has accordion-like structure
        const hasChevron = element.querySelector('svg[class*="Accordion-rotateChevron"], svg[class*="chevron"]');
        const isClickable = element.getAttribute('role') === 'button' || 
                           element.hasAttribute('onclick') || 
                           element.tagName === 'BUTTON' ||
                           element.className.includes('header');
        
        if (hasChevron || isClickable) {
            console.log('Found via text content analysis');
            return element;
        }
    }
    
    return null;
}

function findMarketingAccordionByAccordionStructure() {
    console.log('Looking for accordion structures...');
    
    // Look for common accordion patterns
    const accordionSelectors = [
        '[role="button"][aria-expanded]',
        '[class*="accordion"][class*="header"]',
        '[class*="Accordion"][class*="Header"]',
        'div[class*="row-wrapper"]:has(svg[class*="chevron"])'
    ];
    
    for (const selector of accordionSelectors) {
        const elements = document.querySelectorAll(selector);
        for (const element of elements) {
            const text = element.textContent.trim();
            if (text.includes('Marketing')) {
                console.log('Found via accordion structure');
                return element;
            }
        }
    }
    
    return null;
}

// Expand accordion
async function expandAccordion(accordionHeader) {
    try {
        console.log('Expanding accordion...');
        
        // Check if already expanded
        const isExpanded = accordionHeader.getAttribute('aria-expanded') === 'true' ||
                          accordionHeader.classList.contains('expanded') ||
                          accordionHeader.classList.contains('open');
        
        if (!isExpanded) {
            // Click to expand
            accordionHeader.click();
            
            // Wait for expansion
            await new Promise(resolve => setTimeout(resolve, 800));
            
            // Verify expansion by looking for expanded content
            const nextSibling = accordionHeader.nextElementSibling;
            const isNowExpanded = nextSibling && 
                                 (nextSibling.style.display !== 'none' || 
                                  nextSibling.style.height !== '0px' ||
                                  nextSibling.getAttribute('aria-hidden') === 'false');
            
            if (isNowExpanded) {
                console.log('Accordion expansion confirmed');
                return true;
            }
            
            // Try one more click just in case
            console.log('First click may not have worked, trying again...');
            accordionHeader.click();
            await new Promise(resolve => setTimeout(resolve, 500));
            
            return true; // Assume it worked
        }
        
        console.log('Accordion already expanded');
        return true;
        
    } catch (error) {
        console.error('Error expanding accordion:', error);
        return false;
    }
}

// Click Descriptions link with retry
async function clickDescriptionsLinkWithRetry() {
    console.log('Looking for Descriptions link...');
    
    const maxAttempts = 3;
    
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        console.log(`Attempt ${attempt}/${maxAttempts} to find Descriptions link...`);
        
        // Wait a bit for accordion content to load
        await new Promise(resolve => setTimeout(resolve, 500));
        
        // Try multiple ways to find the link
        const linkSelectors = [
            'a[href*="/descriptions"]',
            'a[href*="descriptions"]',
            '[href*="/descriptions"]',
            'button:has(svg) + a', // Link after a button with icon
            '.button-4-2-573[href*="descriptions"]'
        ];
        
        for (const selector of linkSelectors) {
            const link = document.querySelector(selector);
            if (link) {
                console.log(`Found Descriptions link with selector: ${selector}`);
                
                // Click the link
                try {
                    link.click();
                    console.log('Clicked Descriptions link');
                    
                    // Brief wait for click to register
                    await new Promise(resolve => setTimeout(resolve, 300));
                    return true;
                } catch (error) {
                    console.log(`Click failed for selector ${selector}:`, error.message);
                }
            }
        }
        
        // If not found, wait and try again
        if (attempt < maxAttempts) {
            console.log(`Waiting 500ms before retry ${attempt + 1}...`);
            await new Promise(resolve => setTimeout(resolve, 500));
        }
    }
    
    console.log('Failed to find Descriptions link after all attempts');
    return false;
}

// Wait for descriptions page
async function waitForDescriptionsPage() {
    console.log('Waiting for descriptions page...');
    
    const maxWaitTime = 5000; // 5 seconds max
    const startTime = Date.now();
    
    while (Date.now() - startTime < maxWaitTime) {
        const currentUrl = window.location.href;
        
        if (currentUrl.includes('/descriptions')) {
            console.log('Now on descriptions page!');
            return true;
        }
        
        // Check for descriptions page content
        const descriptionsElements = [
            document.querySelector('textarea'),
            document.querySelector('[class*="description"]'),
            document.querySelector('[data-testid*="description"]')
        ];
        
        if (descriptionsElements.some(el => el !== null)) {
            console.log('Found descriptions page elements');
            return true;
        }
        
        // Wait a bit
        await new Promise(resolve => setTimeout(resolve, 200));
    }
    
    console.log('Timeout waiting for descriptions page');
    return false;
}

// Check for navigation state on page load
function checkNavigationState() {
    try {
        // Restore panel state if it was open before navigation
        const panelStateStr = localStorage.getItem('siderPanelState');
        if (panelStateStr) {
            const panelState = JSON.parse(panelStateStr);
            
            // Check if this is recent (within last 30 seconds)
            if (Date.now() - panelState.timestamp < 30000) {
                // Restore conversation history
                if (panelState.conversation && panelState.conversation.length > 0) {
                    conversationHistory = panelState.conversation;
                }
                
                // If panel was open, open it on this page
                if (panelState.isOpen) {
                    console.log('Restoring panel state...');
                    
                    // Wait for page to load a bit, then open panel
                    setTimeout(() => {
                        const panel = document.getElementById('sider-ai-panel');
                        if (panel && !panel.classList.contains('sider-panel-open')) {
                            togglePanel();
                        }
                    }, 1000);
                }
            }
            
            // Clear the saved state
            localStorage.removeItem('siderPanelState');
        }
        
        // Also check for navigation state (your existing code)
        const navState = localStorage.getItem('siderPropertyNavigation');
        if (!navState) return;
        
        const state = JSON.parse(navState);
        console.log('Navigation state:', state);
        
        const currentUrl = window.location.href;
        
        if (state.step === 'onListingPage' && currentUrl.includes('/listing')) {
            // We're on listing page, find and click property link
            console.log('On listing page, finding property link...');
            
            // Wait a bit for page to load
            setTimeout(() => {
                clickPropertyLinkOnListingPage();
            }, 1000);
        }
        
        if (state.step === 'navigatingToProperty' && currentUrl.includes('/property/v2')) {
            // Successfully reached property page
            console.log('Successfully reached property page!');
            
            // Show success message
            setTimeout(() => {
                const panel = document.getElementById('sider-ai-panel');
                if (panel && panel.classList.contains('sider-panel-open')) {
                    addMessage('assistant', '✅ Successfully navigated to property page! You can now ask questions about this property.');
                    
                    // Update page content
                    pageContent = normalizeText(document.body.innerText || '');
                    
                    // Now navigate to descriptions
                    setTimeout(() => {
                        navigateToDescriptions();
                    }, 1500);
                }
            }, 1000);
            
            // Clear navigation state
            localStorage.removeItem('siderPropertyNavigation');
        }
        
        // Clear old state (older than 30 seconds)
        if (state.timestamp && Date.now() - state.timestamp > 30000) {
            console.log('Clearing old navigation state');
            localStorage.removeItem('siderPropertyNavigation');
        }
        
    } catch (error) {
        console.error('Error checking navigation state:', error);
        localStorage.removeItem('siderPropertyNavigation');
        localStorage.removeItem('siderPanelState');
    }
}

// Remove the old checkPropertyRedirect function and replace with checkNavigationState
// Update the DOMContentLoaded event listener
if (shouldInjectOnPage()) {
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            injectFloatingIcon();
            checkNavigationState(); // Changed from checkPropertyRedirect
        });
    } else {
        injectFloatingIcon();
        checkNavigationState(); // Changed from checkPropertyRedirect
    }
}

// Inject on DOM ready (only on guesty pages)
// Inject on DOM ready (only on guesty pages)
function shouldInjectOnPage() {
    const hostname = window.location.hostname;
    return hostname.includes('guesty.com') || hostname.includes('guesty');
}

// Main initialization function
function initializeExtension() {
    if (!shouldInjectOnPage()) return;

    // Load conversation history from localStorage
    const savedHistory = localStorage.getItem('siderConversationHistory');
    if (savedHistory) {
        try {
            conversationHistory = JSON.parse(savedHistory);
        } catch (e) {
            console.error('Error parsing saved conversation:', e);
            conversationHistory = [];
        }
    }
    
    // Inject floating icon
    injectFloatingIcon();
    
    // Check navigation state
    checkNavigationState();
    
    // Also listen for page changes within SPA (Single Page Application)
    let lastUrl = window.location.href;
    const observer = new MutationObserver(() => {
        if (window.location.href !== lastUrl) {
            lastUrl = window.location.href;
            console.log('URL changed to:', lastUrl);
            
            // Small delay to let page settle
            setTimeout(() => {
                // Re-check navigation state for new page
                checkNavigationState();
                
                // If panel was open, keep it open
                const panelState = localStorage.getItem('siderPanelOpen');
                if (panelState === 'true') {
                    const panel = document.getElementById('sider-ai-panel');
                    if (panel && !panel.classList.contains('sider-panel-open')) {
                        // Re-open panel on new page
                        setTimeout(() => {
                            togglePanel();
                        }, 300);
                    }
                }
            }, 500);
        }
    });
    
    // Start observing
    observer.observe(document, { subtree: true, childList: true });
}

// Initialize when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeExtension);
} else {
    initializeExtension();
}

if (shouldInjectOnPage()) {
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            injectFloatingIcon();
            // checkPropertyRedirect();
        });
    } else {
        injectFloatingIcon();
        // checkPropertyRedirect();
    }
}


// code added for holding the generated answers in every page with dlt chat button below 

// Also add CSS for the clear chat button
const style = document.createElement('style');
style.textContent = `
    .sider-clear-chat-btn {
        background: none;
        border: none;
        color: var(--text-color, #666);
        cursor: pointer;
        padding: 6px;
        border-radius: 4px;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: all 0.2s;
    }
    
    .sider-clear-chat-btn:hover {
        background: rgba(0, 0, 0, 0.1);
        color: var(--text-color, #333);
    }
    
    .sider-header-actions {
        display: flex;
        gap: 8px;
        align-items: center;
    }
`;
document.head.appendChild(style);

