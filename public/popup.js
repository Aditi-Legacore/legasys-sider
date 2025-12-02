// Popup script for Sider AI extension
console.log('Sider AI popup loaded');

// Groq API Configuration
const GROQ_API_KEY = process.env.NEXT_PUBLIC_GROQ_API_KEY;
const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';

let conversationHistory = [];
let pageContent = '';

// DOM Elements
const messagesContainer = document.getElementById('messages');
const inputField = document.getElementById('input');
const sendBtn = document.getElementById('send-btn');
const newChatBtn = document.getElementById('new-chat-btn');
const quickActions = document.querySelectorAll('.quick-action');

// Auto-resize textarea
inputField.addEventListener('input', () => {
    inputField.style.height = 'auto';
    inputField.style.height = Math.min(inputField.scrollHeight, 120) + 'px';
});

// Quick actions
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

// New chat button
newChatBtn.addEventListener('click', () => {
    conversationHistory = [];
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
    inputField.value = '';
    inputField.focus();
});

// Fetch page content and check for pending actions on load
// Fetch page content and check for pending actions on load
window.addEventListener('DOMContentLoaded', () => {
    // 1. Check for pending actions (from context menu) - Run this immediately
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

            inputField.value = prompt;

            // Auto-send for explain and expand
            if (actionType === 'explain' || actionType === 'expand') {
                setTimeout(() => sendMessage(), 500);
            }

            // Clear the pending action
            chrome.storage.local.remove(['pendingAction']);
        }
    });

    // 2. Get page content concurrently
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

// Send message on button click
sendBtn.addEventListener('click', sendMessage);

// Send message on Enter (Shift+Enter for new line)
inputField.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
    }
});

async function sendMessage() {
    const message = inputField.value.trim();

    if (!message) {
        inputField.focus();
        return;
    }

    // Disable input
    inputField.disabled = true;
    sendBtn.disabled = true;

    // Clear welcome message
    const welcome = messagesContainer.querySelector('.welcome');
    if (welcome) welcome.remove();

    // Add user message
    addMessage('user', message);
    inputField.value = '';
    inputField.style.height = 'auto';

    // Show loading
    const loadingId = addLoadingMessage();

    try {
        console.log('Sending to Groq AI:', message);

        // Construct system prompt with page content context
        let systemContent = 'You are Sider AI. Your task is to assist the user with the content of the current web page. ';
        systemContent += 'Rules: 1. You must ONLY answer questions or perform tasks directly related to the provided page content or selected text. ';
        systemContent += '2. If the user asks a question unrelated to the page content, you must reply exactly: "I can only answer questions about the current page\'s content." ';
        systemContent += '3. When explaining text, be thorough but easy to understand. ';
        systemContent += '4. When expanding text, add relevant context and details based on the page content. ';

        if (pageContent) {
            // Truncate page content if too long to avoid token limits (approx 15000 chars)
            const truncatedContent = pageContent.substring(0, 15000);
            systemContent += `\n\nContext (Current Page Content):\n${truncatedContent}`;
        }

        const response = await fetch(GROQ_API_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${GROQ_API_KEY}`
            },
            body: JSON.stringify({
                model: 'llama-3.3-70b-versatile',
                messages: [
                    {
                        role: 'system',
                        content: systemContent
                    },
                    ...conversationHistory,
                    {
                        role: 'user',
                        content: message
                    }
                ],
                temperature: 0.7,
                max_tokens: 2048,
                top_p: 1,
                stream: false
            })
        });

        console.log('Response status:', response.status);

        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            console.error('API Error:', errorData);

            let errorMessage = 'Failed to get response from AI.';
            if (response.status === 401) {
                errorMessage = 'Authentication failed. Please check API key.';
            } else if (response.status === 429) {
                errorMessage = 'Rate limit exceeded. Please wait a moment and try again.';
            } else if (errorData.error?.message) {
                errorMessage = errorData.error.message;
            }

            throw new Error(errorMessage);
        }

        const data = await response.json();
        console.log('API Response:', data);

        if (!data.choices || !data.choices[0] || !data.choices[0].message) {
            throw new Error('Invalid response format from AI');
        }

        const aiResponse = data.choices[0].message.content;

        // Update conversation history
        conversationHistory.push(
            { role: 'user', content: message },
            { role: 'assistant', content: aiResponse }
        );

        // Remove loading and add AI response
        removeLoadingMessage(loadingId);
        addMessage('assistant', aiResponse);

    } catch (error) {
        console.error('Groq API Error:', error);
        removeLoadingMessage(loadingId);
        addMessage('assistant', '❌ ' + error.message);
    } finally {
        // Re-enable input
        inputField.disabled = false;
        sendBtn.disabled = false;
        inputField.focus();
    }
}

function addMessage(role, content) {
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

    // Scroll to bottom
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

function addLoadingMessage() {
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
    const loadingDiv = document.getElementById(loadingId);
    if (loadingDiv) loadingDiv.remove();
}

// Show language selector inside the popup
function showLanguageSelector() {
    // Clear welcome message
    const welcome = messagesContainer.querySelector('.welcome');
    if (welcome) welcome.remove();

    // Create language selector UI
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

    // Add click handlers for language options
    document.querySelectorAll('.language-option').forEach(btn => {
        btn.addEventListener('click', () => {
            const language = btn.dataset.lang;
            startTranslation(language);
        });
    });

    // Add handler for custom language
    document.getElementById('custom-language-btn').addEventListener('click', () => {
        const language = document.getElementById('custom-language-input').value.trim();
        if (language) {
            startTranslation(language);
        }
    });

    // Allow Enter key for custom language
    document.getElementById('custom-language-input').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            const language = e.target.value.trim();
            if (language) {
                startTranslation(language);
            }
        }
    });
}

// Start translation with selected language
async function startTranslation(language) {
    // Remove language selector
    const selector = messagesContainer.querySelector('.language-selector');
    if (selector) selector.remove();

    // Add user message showing selected language
    addMessage('user', `Translate to ${language}`);

    // Set translation prompt and auto-send
    inputField.value = `Please translate the entire current page content into ${language}. Provide the complete translation.`;
    await sendMessage();
}

// Focus input on load
inputField.focus();
