// Popup script for Sider AI extension
console.log('Sider AI popup loaded');

// -------------------- CONFIG --------------------
// NOTE: Storing API keys in the popup is insecure. Move your API key to a backend endpoint
// and call that endpoint from the popup, or store in chrome.storage (still not ideal).
const GROQ_API_KEY = 'test_key';
const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';

// If you want to send extracted content to your backend API
const BACKEND_STORE_URL = 'https://your-backend.example.com/store-page'; // <-- change this

// -------------------- STATE --------------------
let conversationHistory = [];
let pageContent = '';

// -------------------- DOM --------------------
const messagesContainer = document.getElementById('messages');
const inputField = document.getElementById('input');
const sendBtn = document.getElementById('send-btn');
const newChatBtn = document.getElementById('new-chat-btn');
const quickActions = document.querySelectorAll('.quick-action');

// Defensive: some pages/popups might not have expected elements
if (!messagesContainer || !inputField || !sendBtn) {
    console.error('popup.js: missing expected DOM elements (messages/input/send-btn).');
}

// -------------------- UI helpers --------------------
function addMessage(role, content) {
    if (!messagesContainer) return;
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${role}`;

    const messageContent = document.createElement('div');
    messageContent.className = 'message-content';

    const bubble = document.createElement('div');
    bubble.className = 'message-bubble';
    bubble.textContent = content;

    messageContent.appendChild(bubble);

    // Add copy button for assistant messages
    if (role === 'assistant') {
        const actions = document.createElement('div');
        actions.className = 'message-actions';

        const copyBtn = document.createElement('button');
        copyBtn.className = 'action-btn';
        copyBtn.textContent = '📋 Copy';
        copyBtn.addEventListener('click', () => {
            navigator.clipboard.writeText(content).then(() => {
                copyBtn.textContent = '✓ Copied';
                setTimeout(() => {
                    copyBtn.textContent = '📋 Copy';
                }, 2000);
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
    if (!messagesContainer) return null;
    const loadingDiv = document.createElement('div');
    const loadingId = 'loading-' + Date.now();
    loadingDiv.id = loadingId;
    loadingDiv.className = 'message assistant';

    const messageContent = document.createElement('div');
    messageContent.className = 'message-content';

    const bubble = document.createElement('div');
    bubble.className = 'message-bubble';
    bubble.innerHTML = `
        <div class="loading">
            <div class="loading-dot"></div>
            <div class="loading-dot"></div>
            <div class="loading-dot"></div>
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

// Resize textarea
if (inputField) {
    inputField.addEventListener('input', () => {
        inputField.style.height = 'auto';
        inputField.style.height = Math.min(inputField.scrollHeight, 120) + 'px';
    });
}

// -------------------- Quick actions --------------------
if (quickActions && quickActions.length) {
    quickActions.forEach(action => {
        action.addEventListener('click', async () => {
            const actionType = action.dataset.prompt;

            if (actionType === 'Translate to English') {
                showLanguageSelector();
            } else if (actionType === 'Summarize this for me') {
                inputField.value = "Please provide a concise summary of the current page content.";
                await sendMessage();
            } else if (actionType === 'Explain this in simple terms') {
                inputField.value = "Please explain the current page content in simple terms.";
                await sendMessage();
            } else {
                inputField.value = actionType;
                inputField.focus();
            }
        });
    });
}

// -------------------- New chat --------------------
if (newChatBtn) {
    newChatBtn.addEventListener('click', () => {
        conversationHistory = [];
        if (messagesContainer) {
            messagesContainer.innerHTML = `
                <div class="welcome">
                    <div class="welcome-icon">
                        <svg width="32" height="32" viewBox="0 0 24 24" fill="none">
                            <path d="M12 4L16 8H14V12H16L12 16L8 12H10V8H8L12 4Z" fill="white"/>
                        </svg>
                    </div>
                    <h2>Hi, I'm Sider AI</h2>
                    <p>I can help you explain, expand, or answer questions about any text. How can I assist you today?</p>
                </div>
            `;
        }
        if (inputField) {
            inputField.value = '';
            inputField.focus();
        }
    });
}

// -------------------- Page content prefetch + pending actions --------------------
window.addEventListener('DOMContentLoaded', () => {
    // 1. Check for pending actions (from context menu)
    chrome.storage.local.get(['pendingAction'], (result) => {
        if (result.pendingAction) {
            const { text, actionType } = result.pendingAction;

            let prompt = '';
            if (actionType === 'explain') {
                prompt = `Please explain the following text in detail:\n\n${text}`;
            } else if (actionType === 'expand') {
                prompt = `Please expand on the following text with more details and context:\n\n${text}`;
            } else if (actionType === 'ask') {
                prompt = text;
            }

            if (inputField) inputField.value = prompt;

            // Auto-send for explain and expand
            if (actionType === 'explain' || actionType === 'expand') {
                setTimeout(() => sendMessage(), 500);
            }

            chrome.storage.local.remove(['pendingAction']);
        }
    });

    // 2. Get page content concurrently (best-effort)
    (async () => {
        try {
            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            if (tab) {
                const response = await chrome.tabs.sendMessage(tab.id, { action: 'getPageContent' });
                if (response && response.content) {
                    pageContent = response.content;
                    console.log('Page content loaded, length:', pageContent.length);
                }
            }
        } catch (err) {
            console.log('Could not fetch page content (might be restricted page):', err);
        }
    })();
});

// -------------------- Keyword search helper --------------------
async function searchKeyword(keyword) {
    try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (!tab) return null;

        // Send message via background for reliability (background forwards to content script)
        return new Promise((resolve) => {
            chrome.runtime.sendMessage({ action: 'searchKeyword', keyword }, (response) => {
                if (chrome.runtime.lastError) {
                    resolve({ error: chrome.runtime.lastError.message });
                } else {
                    resolve(response);
                }
            });
        });
    } catch (err) {
        return { error: err.message || 'searchKeyword failure' };
    }
}

// -------------------- Backend store helper (example) --------------------
async function sendToBackendStore(payload) {
    // Example: send extracted content to your backend for storage.
    // Replace BACKEND_STORE_URL with your actual endpoint and secure it with server-side auth.
    try {
        const res = await fetch(BACKEND_STORE_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        return res.ok ? await res.json().catch(() => ({ ok: true })) : { error: 'backend returned ' + res.status };
    } catch (err) {
        return { error: err.message || 'network error' };
    }
}

// -------------------- Send message to Groq --------------------
async function callGroqAPI(systemContent, userMessagesArray) {
    // userMessagesArray: array of {role, content}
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

// -------------------- Main sender --------------------
async function sendMessage() {
    if (!inputField) return;
    const message = inputField.value.trim();

    if (!message) {
        inputField.focus();
        return;
    }

    // If message is a keyword search command: "find dog" or "search cat"
    const lower = message.toLowerCase();
    if (lower.startsWith('find ') || lower.startsWith('search ')) {
        const keyword = message.split(/\s+/).slice(1).join(' ').trim();
        if (!keyword) {
            addMessage('assistant', 'Please provide a keyword after "find" or "search".');
            return;
        }

        // UI: show user's command then show loading
        addMessage('user', message);
        inputField.value = '';
        const loadingId = addLoadingMessage();

        try {
            const response = await searchKeyword(keyword);
            removeLoadingMessage(loadingId);

            if (!response) {
                addMessage('assistant', `No response from content script for keyword "${keyword}".`);
                return;
            }
            if (response.error) {
                addMessage('assistant', `Error: ${response.error}`);
                return;
            }

            const relatedContent = response.result || '';
            if (!relatedContent || relatedContent.trim().length === 0) {
                addMessage('assistant', `No content related to "${keyword}" found on this page.`);
                return;
            }

            // Show the extracted content
            addMessage('assistant', `Here are the parts of the page related to "${keyword}":\n\n${relatedContent}`);

            // OPTIONAL: automatically send to your backend for storage — commented out
            // const storeResult = await sendToBackendStore({ url: (await chrome.tabs.query({active:true,currentWindow:true}))[0].url, keyword, content: relatedContent });
            // addMessage('assistant', `Stored to backend: ${JSON.stringify(storeResult).slice(0,200)}`);

            return;
        } catch (err) {
            removeLoadingMessage(loadingId);
            addMessage('assistant', 'Error searching page: ' + (err.message || err));
            return;
        }
    }

    // Otherwise handle as normal AI query
    // Disable input
    inputField.disabled = true;
    if (sendBtn) sendBtn.disabled = true;

    // Clear welcome if present
    const welcome = messagesContainer?.querySelector('.welcome');
    if (welcome) welcome.remove();

    // Add user message and reset input
    addMessage('user', message);
    inputField.value = '';
    inputField.style.height = 'auto';

    // Show loading
    const loadingId = addLoadingMessage();

    try {
        // Compose system content and include page content if available (truncated)
        let systemContent = 'You are Sider AI. Your task is to assist the user with the content of the current web page. ';
        systemContent += 'Rules: 1. You must ONLY answer questions or perform tasks directly related to the provided page content or selected text. ';
        systemContent += '2. If the user asks a question unrelated to the page content, you must reply exactly: "I can only answer questions about the current page\'s content." ';
        systemContent += '3. When explaining text, be thorough but easy to understand. ';
        systemContent += '4. When expanding text, add relevant context and details based on the page content. ';

        if (pageContent) {
            const truncated = pageContent.substring(0, 15000);
            systemContent += `\n\nContext (Current Page Content):\n${truncated}`;
        }

        // Build user messages: include conversation history + current message
        const userMessages = [...conversationHistory, { role: 'user', content: message }];

        // Call Groq
        const groqResp = await callGroqAPI(systemContent, userMessages);
        removeLoadingMessage(loadingId);

        if (groqResp.error) {
            addMessage('assistant', '❌ ' + groqResp.error);
        } else {
            const aiResponse = groqResp.content;
            // Update history and UI
            conversationHistory.push({ role: 'user', content: message }, { role: 'assistant', content: aiResponse });
            addMessage('assistant', aiResponse);
        }
    } catch (err) {
        removeLoadingMessage(loadingId);
        addMessage('assistant', '❌ ' + (err.message || err));
    } finally {
        inputField.disabled = false;
        if (sendBtn) sendBtn.disabled = false;
        inputField.focus();
    }
}

// Bind send button and Enter key
if (sendBtn) sendBtn.addEventListener('click', sendMessage);
if (inputField) {
    inputField.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            sendMessage();
        }
    });
}

// -------------------- Translation UI (unchanged) --------------------
function showLanguageSelector() {
    if (messagesContainer) {
        const welcome = messagesContainer.querySelector('.welcome');
        if (welcome) welcome.remove();

        const languageSelectorDiv = document.createElement('div');
        languageSelectorDiv.className = 'language-selector';
        languageSelectorDiv.innerHTML = `
            <div class="language-selector-header">
                <h3>Select Translation Language</h3>
                <p>Choose a language to translate the page content</p>
            </div>
            <div class="language-options">
                <button class="language-option" data-lang="Spanish">🇪🇸 Spanish</button>
                <button class="language-option" data-lang="French">🇫🇷 French</button>
                <button class="language-option" data-lang="German">🇩🇪 German</button>
                <button class="language-option" data-lang="Chinese">🇨🇳 Chinese</button>
                <button class="language-option" data-lang="Hindi">🇮🇳 Hindi</button>
                <button class="language-option" data-lang="Japanese">🇯🇵 Japanese</button>
                <button class="language-option" data-lang="Arabic">🇸🇦 Arabic</button>
                <button class="language-option" data-lang="Russian">🇷🇺 Russian</button>
                <button class="language-option" data-lang="Portuguese">🇵🇹 Portuguese</button>
                <button class="language-option" data-lang="Italian">🇮🇹 Italian</button>
            </div>
            <div class="custom-language">
                <input type="text" id="custom-language-input" placeholder="Or type a custom language..." />
                <button id="custom-language-btn">Translate</button>
            </div>
        `;
        messagesContainer.appendChild(languageSelectorDiv);
        messagesContainer.scrollTop = messagesContainer.scrollHeight;

        // handlers
        document.querySelectorAll('.language-option').forEach(btn => {
            btn.addEventListener('click', () => {
                const language = btn.dataset.lang;
                startTranslation(language);
            });
        });

        const customBtn = document.getElementById('custom-language-btn');
        const customInput = document.getElementById('custom-language-input');
        if (customBtn && customInput) {
            customBtn.addEventListener('click', () => {
                const language = customInput.value.trim();
                if (language) startTranslation(language);
            });
            customInput.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    const language = customInput.value.trim();
                    if (language) startTranslation(language);
                }
            });
        }
    }
}

async function startTranslation(language) {
    const selector = messagesContainer.querySelector('.language-selector');
    if (selector) selector.remove();

    addMessage('user', `Translate to ${language}`);
    inputField.value = `Please translate the entire current page content into ${language}. Provide the complete translation.`;
    await sendMessage();
}

// Focus input on load
if (inputField) inputField.focus();
