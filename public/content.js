// Content script for Sider AI extension
console.log('Sider AI content script loaded');

// Groq API Configuration
const GROQ_API_KEY = process.env.NEXT_PUBLIC_GROQ_API_KEY;
const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';

// Create floating icon
function createFloatingIcon() {
  const icon = document.createElement('div');
  icon.id = 'sider-ai-floating-icon';
  icon.innerHTML = `
    <svg width="32" height="32" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="16" cy="16" r="16" fill="url(#gradient)"/>
      <path d="M16 8L20 12H18V16H20L16 20L12 16H14V12H12L16 8Z" fill="white"/>
      <defs>
        <linearGradient id="gradient" x1="0" y1="0" x2="32" y2="32">
          <stop offset="0%" stop-color="#6366f1"/>
          <stop offset="100%" stop-color="#8b5cf6"/>
        </linearGradient>
      </defs>
    </svg>
  `;

  icon.addEventListener('click', () => {
    toggleSiderPanel();
  });

  document.body.appendChild(icon);
}

// Create Sider AI Panel
let siderPanel = null;
let conversationHistory = [];
let pageContent = '';

function createSiderPanel() {
  if (siderPanel) return siderPanel;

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
          <h3>Sider AI Assistant</h3>
          <p>Powered by Groq AI</p>
        </div>
      </div>
      <div class="sider-header-actions">
        <button class="sider-theme-toggle" id="sider-theme-toggle" title="Toggle theme">
          <svg width="18" height="18" viewBox="0 0 20 20" fill="currentColor" class="theme-icon-light">
            <path d="M10 2a1 1 0 011 1v1a1 1 0 11-2 0V3a1 1 0 011-1zm4 8a4 4 0 11-8 0 4 4 0 018 0zm-.464 4.95l.707.707a1 1 0 001.414-1.414l-.707-.707a1 1 0 00-1.414 1.414zm2.12-10.607a1 1 0 010 1.414l-.706.707a1 1 0 11-1.414-1.414l.707-.707a1 1 0 011.414 0zM17 11a1 1 0 100-2h-1a1 1 0 100 2h1zm-7 4a1 1 0 011 1v1a1 1 0 11-2 0v-1a1 1 0 011-1zM5.05 6.464A1 1 0 106.465 5.05l-.708-.707a1 1 0 00-1.414 1.414l.707.707zm1.414 8.486l-.707.707a1 1 0 01-1.414-1.414l.707-.707a1 1 0 011.414 1.414zM4 11a1 1 0 100-2H3a1 1 0 000 2h1z"/>
          </svg>
          <svg width="18" height="18" viewBox="0 0 20 20" fill="currentColor" class="theme-icon-dark" style="display:none;">
            <path d="M17.293 13.293A8 8 0 016.707 2.707a8.001 8.001 0 1010.586 10.586z"/>
          </svg>
        </button>
        <button class="sider-close-btn" id="sider-close-btn" title="Close">
          <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
            <path d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"/>
          </svg>
        </button>
      </div>
    </div>
    
    <button class="side-menu-toggle" id="side-menu-toggle" title="Quick Actions">
      <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
        <circle cx="8" cy="3" r="1.5"/>
        <circle cx="8" cy="8" r="1.5"/>
        <circle cx="8" cy="13" r="1.5"/>
      </svg>
    </button>
    
    <div class="sider-side-menu" id="sider-panel-side-menu">
      <button class="panel-side-icon" id="panel-side-summarize" title="Summarize Page">
        <svg width="18" height="18" viewBox="0 0 16 16" fill="currentColor">
          <path d="M2 4h12v1H2V4zm0 3h12v1H2V7zm0 3h8v1H2v-1z"/>
        </svg>
      </button>
      <button class="panel-side-icon" id="panel-side-translate" title="Translate Page">
        <svg width="18" height="18" viewBox="0 0 16 16" fill="currentColor">
          <circle cx="8" cy="8" r="6"/>
          <path d="M8 2v12M2 8h12"/>
        </svg>
      </button>
      <button class="panel-side-icon" id="panel-side-read" title="Read This Page">
        <svg width="18" height="18" viewBox="0 0 16 16" fill="currentColor">
          <path d="M4 2h8a2 2 0 012 2v8a2 2 0 01-2 2H4a2 2 0 01-2-2V4a2 2 0 012-2zm1 3h6v1H5V5zm0 2h6v1H5V7zm0 2h4v1H5V9z"/>
        </svg>
      </button>
    </div>
    
    <div class="sider-messages" id="sider-messages">
      <div class="sider-welcome">
        <div class="sider-welcome-icon">
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none">
            <path d="M12 4L16 8H14V12H16L12 16L8 12H10V8H8L12 4Z" fill="url(#grad2)"/>
            <defs>
              <linearGradient id="grad2" x1="8" y1="4" x2="16" y2="16">
                <stop offset="0%" stop-color="#6366f1"/>
                <stop offset="100%" stop-color="#8b5cf6"/>
              </linearGradient>
            </defs>
          </svg>
        </div>
        <h2>Welcome to Sider AI</h2>
        <p>Select text and click Explain, Expand, or Ask AI to get started.</p>
      </div>
    </div>
    <div class="sider-input-container">
      <textarea
        id="sider-input"
        placeholder="Ask me anything..."
        rows="2"
      ></textarea>
      <button id="sider-send-btn" class="sider-send-btn">
        <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
          <path d="M2 3l16 7-16 7V3zm2 11.5V12l8-2-8-2V5.5L15.5 10 4 14.5z"/>
        </svg>
      </button>
    </div>
  `;

  document.body.appendChild(panel);
  siderPanel = panel;

  // Add event listeners
  document.getElementById('sider-close-btn').addEventListener('click', closeSiderPanel);
  document.getElementById('sider-send-btn').addEventListener('click', sendMessage);
  document.getElementById('sider-theme-toggle').addEventListener('click', toggleTheme);

  // Side menu toggle
  document.getElementById('side-menu-toggle').addEventListener('click', () => {
    const menu = document.getElementById('sider-panel-side-menu');
    menu.classList.toggle('menu-open');
  });

  // Panel side menu listeners
  document.getElementById('panel-side-summarize').addEventListener('click', () => {
    const prompt = 'Please provide a concise summary of the current page content.';
    const inputField = document.getElementById('sider-input');
    inputField.value = prompt;
    setTimeout(() => sendMessage(), 300);
  });

  document.getElementById('panel-side-translate').addEventListener('click', () => {
    showLanguageSelector();
  });

  document.getElementById('panel-side-read').addEventListener('click', () => {
    showReadPageInterface();
  });

  const inputField = document.getElementById('sider-input');
  inputField.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  });

  // Load saved theme
  const savedTheme = localStorage.getItem('sider-theme') || 'light';
  if (savedTheme === 'dark') {
    panel.classList.add('sider-dark-mode');
    updateThemeIcon(true);
  }

  return panel;
}

// Listen for messages from background script
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'siderContextAction') {
    const { actionType, text } = request;
    let prompt = '';
    let autoSend = false;

    if (actionType === 'explain') {
      prompt = `Please explain the following text in detail:\n\n${text}`;
      autoSend = true;
    } else if (actionType === 'expand') {
      prompt = `Please expand on the following text with more details and context:\n\n${text}`;
      autoSend = true;
    } else if (actionType === 'ask') {
      prompt = text;
      autoSend = false;
    }

    openSiderPanel(prompt, autoSend);
  }
});

function toggleTheme() {
  const panel = document.getElementById('sider-ai-panel');
  const isDark = panel.classList.toggle('sider-dark-mode');
  localStorage.setItem('sider-theme', isDark ? 'dark' : 'light');
  updateThemeIcon(isDark);
}

function updateThemeIcon(isDark) {
  const lightIcon = document.querySelector('.theme-icon-light');
  const darkIcon = document.querySelector('.theme-icon-dark');
  if (lightIcon && darkIcon) {
    lightIcon.style.display = isDark ? 'none' : 'block';
    darkIcon.style.display = isDark ? 'block' : 'none';
  }
}

function toggleSiderPanel() {
  const panel = createSiderPanel();
  if (panel.classList.contains('sider-panel-open')) {
    closeSiderPanel();
  } else {
    openSiderPanel();
  }
}

function openSiderPanel(message = '', autoSend = false) {
  const panel = createSiderPanel();
  panel.classList.add('sider-panel-open');

  if (message) {
    document.getElementById('sider-input').value = message;
    if (autoSend) {
      setTimeout(() => sendMessage(), 300);
    }
  }
}

function closeSiderPanel() {
  if (siderPanel) {
    siderPanel.classList.remove('sider-panel-open');
  }
}

// Send message to Groq AI
async function sendMessage() {
  const input = document.getElementById('sider-input');
  const sendBtn = document.getElementById('sider-send-btn');
  const messagesContainer = document.getElementById('sider-messages');
  const message = input.value.trim();

  // Validation
  if (!message) {
    input.focus();
    return;
  }

  // Disable input during processing
  input.disabled = true;
  sendBtn.disabled = true;

  // Clear welcome message
  const welcome = messagesContainer.querySelector('.sider-welcome');
  if (welcome) welcome.remove();

  // Add user message
  addMessage('user', message);
  input.value = '';

  // Show loading
  const loadingId = addLoadingMessage();

  try {
    console.log('Sending to Groq AI:', message);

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
    input.disabled = false;
    sendBtn.disabled = false;
    input.focus();
  }
}

function addMessage(role, content) {
  const messagesContainer = document.getElementById('sider-messages');
  const messageDiv = document.createElement('div');
  messageDiv.className = `sider-message sider-message-${role}`;

  const messageContent = document.createElement('div');
  messageContent.className = 'sider-message-content';

  const bubble = document.createElement('div');
  bubble.className = 'sider-message-bubble';
  bubble.textContent = content;

  messageContent.appendChild(bubble);

  // Add copy button for assistant messages
  if (role === 'assistant') {
    const copyBtn = document.createElement('button');
    copyBtn.className = 'sider-copy-btn';
    copyBtn.innerHTML = `
      <svg width="14" height="14" viewBox="0 0 20 20" fill="currentColor">
        <path d="M8 3a1 1 0 011-1h2a1 1 0 110 2H9a1 1 0 01-1-1z"/>
        <path d="M6 3a2 2 0 00-2 2v11a2 2 0 002 2h8a2 2 0 002-2V5a2 2 0 00-2-2 3 3 0 01-3 3H9a3 3 0 01-3-3z"/>
      </svg>
      <span>Copy</span>
    `;
    copyBtn.addEventListener('click', () => copyToClipboard(content, copyBtn));
    messageContent.appendChild(copyBtn);
  }

  messageDiv.appendChild(messageContent);
  messagesContainer.appendChild(messageDiv);

  // Scroll to bottom
  messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

function copyToClipboard(text, button) {
  navigator.clipboard.writeText(text).then(() => {
    const originalHTML = button.innerHTML;
    button.classList.add('copied');
    button.innerHTML = `
      <svg width="14" height="14" viewBox="0 0 20 20" fill="currentColor">
        <path fill-rule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"/>
      </svg>
      <span>Copied!</span>
    `;
    setTimeout(() => {
      button.classList.remove('copied');
      button.innerHTML = originalHTML;
    }, 2000);
  }).catch(err => {
    console.error('Failed to copy:', err);
  });
}

function addLoadingMessage() {
  const messagesContainer = document.getElementById('sider-messages');
  const loadingDiv = document.createElement('div');
  const loadingId = 'loading-' + Date.now();
  loadingDiv.id = loadingId;
  loadingDiv.className = 'sider-message sider-message-assistant';
  loadingDiv.innerHTML = `
    <div class="sider-message-bubble">
      <div class="sider-loading">
        <div class="sider-loading-dot"></div>
        <div class="sider-loading-dot"></div>
        <div class="sider-loading-dot"></div>
      </div>
    </div>
  `;

  messagesContainer.appendChild(loadingDiv);
  messagesContainer.scrollTop = messagesContainer.scrollHeight;

  return loadingId;
}

function removeLoadingMessage(loadingId) {
  const loadingDiv = document.getElementById(loadingId);
  if (loadingDiv) loadingDiv.remove();
}

// Create text selection toolbar
let selectionToolbar = null;

function createSelectionToolbar() {
  if (selectionToolbar) return selectionToolbar;

  const toolbar = document.createElement('div');
  toolbar.id = 'sider-ai-selection-toolbar';
  toolbar.innerHTML = `
    <button class="sider-ai-btn" data-action="explain">
      <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
        <path d="M8 0a8 8 0 100 16A8 8 0 008 0zm1 12H7v-2h2v2zm0-3H7V4h2v5z"/>
      </svg>
      Explain
    </button>
    <button class="sider-ai-btn" data-action="expand">
      <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
        <path d="M0 0h7v7H0V0zm9 0h7v7H9V0zM0 9h7v7H0V9zm9 0h7v7H9V9z"/>
      </svg>
      Expand
    </button>
    <button class="sider-ai-btn" data-action="ask">
      <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
        <path d="M14 1a1 1 0 011 1v8a1 1 0 01-1 1H4.414L1 14.414V2a1 1 0 011-1h12z"/>
      </svg>
      Ask AI
    </button>
  `;

  // Add click handlers
  toolbar.querySelectorAll('.sider-ai-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const action = e.currentTarget.dataset.action;
      const selectedText = window.getSelection().toString().trim();

      if (selectedText) {
        let prompt = '';
        let autoSend = false;

        if (action === 'explain') {
          prompt = `Please explain the following text in detail:\n\n${selectedText}`;
          autoSend = true;
        } else if (action === 'expand') {
          prompt = `Please expand on the following text with more details and context:\n\n${selectedText}`;
          autoSend = true;
        } else if (action === 'ask') {
          prompt = selectedText;
          autoSend = false;
        }

        openSiderPanel(prompt, autoSend);
        hideSelectionToolbar();
      }
    });
  });

  document.body.appendChild(toolbar);
  selectionToolbar = toolbar;
  return toolbar;
}

function showSelectionToolbar(x, y) {
  const toolbar = createSelectionToolbar();
  toolbar.style.display = 'flex';
  toolbar.style.left = `${x}px`;
  toolbar.style.top = `${y}px`;
}

function hideSelectionToolbar() {
  if (selectionToolbar) {
    selectionToolbar.style.display = 'none';
  }
}

// Handle text selection
document.addEventListener('mouseup', (e) => {
  setTimeout(() => {
    const selectedText = window.getSelection().toString().trim();

    if (selectedText && selectedText.length > 0) {
      const selection = window.getSelection();
      if (selection.rangeCount > 0) {
        const range = selection.getRangeAt(0);
        const container = range.commonAncestorContainer;

        // Check if selection is inside Sider panel
        const siderPanel = document.getElementById('sider-ai-panel');
        if (siderPanel && siderPanel.contains(container.nodeType === 1 ? container : container.parentNode)) {
          return;
        }

        const rect = range.getBoundingClientRect();

        // Position toolbar above selection
        const x = rect.left + (rect.width / 2) - 150; // Center toolbar
        const y = rect.top + window.scrollY - 50; // Above selection

        showSelectionToolbar(x, y);
      }
    } else {
      hideSelectionToolbar();
    }
  }, 10);
});

// Hide toolbar when clicking outside
document.addEventListener('mousedown', (e) => {
  if (selectionToolbar && !selectionToolbar.contains(e.target)) {
    const selectedText = window.getSelection().toString().trim();
    if (!selectedText) {
      hideSelectionToolbar();
    }
  }
});

// Get page content
function getPageContent() {
  const elements = document.querySelectorAll('p, h1, h2, h3, h4, h5, h6, li, td, th, div[role="main"], article, section');
  let content = '';

  elements.forEach(el => {
    const text = el.textContent.trim();
    if (text && text.length > 10) { // Filter out very short texts
      content += text + '\n\n';
    }
  });

  // Remove excessive whitespace
  content = content.replace(/\n{3,}/g, '\n\n').trim();

  // Limit content length to avoid token limits
  if (content.length > 15000) {
    content = content.substring(0, 15000) + '...';
  }

  return content;
}

// Initialize
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    createFloatingIcon();
    pageContent = getPageContent();
  });
} else {
  createFloatingIcon();
  pageContent = getPageContent();
}

// Show language selector inside the panel
function showLanguageSelector() {
  const messagesContainer = document.getElementById('sider-messages');

  // Clear welcome message if exists
  const welcome = messagesContainer.querySelector('.sider-welcome');
  if (welcome) welcome.remove();

  // Create language selector UI
  const languageSelectorDiv = document.createElement('div');
  languageSelectorDiv.className = 'sider-language-selector';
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
function startTranslation(language) {
  const messagesContainer = document.getElementById('sider-messages');

  // Remove language selector
  const selector = messagesContainer.querySelector('.sider-language-selector');
  if (selector) selector.remove();

  // Add user message showing selected language
  addMessage('user', `Translate to ${language}`);

  // Create and auto-send translation prompt
  const inputField = document.getElementById('sider-input');
  inputField.value = `Please translate the entire current page content into ${language}. Provide the complete translation.`;

  // Auto-send the message
  setTimeout(() => sendMessage(), 300);
}

// Show read page interface inside the panel
function showReadPageInterface() {
  const messagesContainer = document.getElementById('sider-messages');

  // Refresh page content to ensure it's up to date
  pageContent = getPageContent();

  // Clear welcome message if exists
  const welcome = messagesContainer.querySelector('.sider-welcome');
  if (welcome) welcome.remove();

  // Get current page information
  const pageUrl = window.location.href;
  const pageTitle = document.title || 'Untitled Page';
  const favicon = document.querySelector('link[rel*="icon"]')?.href ||
    `https://www.google.com/s2/favicons?domain=${window.location.hostname}&sz=32`;

  // Add page info as a message in chat
  const pageInfoDiv = document.createElement('div');
  pageInfoDiv.className = 'sider-message sider-message-assistant';
  pageInfoDiv.innerHTML = `
    <div class="sider-message-content">
      <div class="sider-page-info-card">
        <div class="page-info-header">
          <div class="page-icon">
            <img src="${favicon}" alt="Page icon" onerror="this.src='data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 24 24%22 fill=%22%236366f1%22><path d=%22M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z%22/></svg>'" />
          </div>
          <div class="page-info-details">
            <div class="page-info-title">${pageTitle}</div>
            <div class="page-info-url">${pageUrl}</div>
          </div>
        </div>
        <div class="page-info-actions">
          <button class="page-info-action-btn btn-summarize">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
              <path d="M2 4h12v1H2V4zm0 3h12v1H2V7zm0 3h8v1H2v-1z"/>
            </svg>
            Summarize
          </button>
          <button class="page-info-action-btn btn-questions">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
              <path d="M8 0a8 8 0 100 16A8 8 0 008 0zm1 12H7v-2h2v2zm0-3H7V4h2v5z"/>
            </svg>
            Ask Questions
          </button>
        </div>
      </div>
    </div>
  `;

  messagesContainer.appendChild(pageInfoDiv);
  messagesContainer.scrollTop = messagesContainer.scrollHeight;

  // Add click handlers for actions using scoped selectors
  // This ensures we attach listeners to the buttons inside THIS specific message
  const summarizeBtn = pageInfoDiv.querySelector('.btn-summarize');
  const questionsBtn = pageInfoDiv.querySelector('.btn-questions');

  if (summarizeBtn) {
    summarizeBtn.addEventListener('click', () => {
      const prompt = 'Please provide a concise summary of the current page content.';
      const inputField = document.getElementById('sider-input');
      inputField.value = prompt;
      setTimeout(() => sendMessage(), 300);
    });
  }

  if (questionsBtn) {
    questionsBtn.addEventListener('click', () => {
      generateSuggestedQuestions();
    });
  }
}

// Generate suggested questions about the current page
// Generate suggested questions about the current page
async function generateSuggestedQuestions() {
  const messagesContainer = document.getElementById('sider-messages');

  // Show loading
  const loadingId = addLoadingMessage();

  try {
    const systemContent = 'You are Sider AI. Generate 4 relevant, interesting questions that a user might want to ask about the current page content. The questions should be concise and directly related to the page content. Return ONLY the questions, one per line, numbered 1-4.';

    // Ensure page content is available
    if (!pageContent || pageContent.length < 50) {
      // Try to get content again if it's missing
      pageContent = getPageContent();
      if (!pageContent || pageContent.length < 50) {
        throw new Error('Insufficient page content to generate questions.');
      }
    }

    const truncatedContent = pageContent.substring(0, 15000);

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
            content: systemContent + `\n\nPage Content:\n${truncatedContent}`
          },
          {
            role: 'user',
            content: 'Generate 4 relevant questions about this page.'
          }
        ],
        temperature: 0.7,
        max_tokens: 500,
        top_p: 1,
        stream: false
      })
    });

    if (!response.ok) {
      throw new Error('Failed to generate questions');
    }

    const data = await response.json();
    const questionsText = data.choices[0].message.content;

    // Parse questions
    const questions = questionsText
      .split('\n')
      .filter(q => q.trim())
      .map(q => q.replace(/^\d+\.\s*/, '').trim())
      .filter(q => q.length > 0)
      .slice(0, 4);

    // Remove loading
    removeLoadingMessage(loadingId);

    // Display questions as clickable buttons
    displaySuggestedQuestions(questions);

  } catch (error) {
    console.error('Error generating questions:', error);
    removeLoadingMessage(loadingId);
    addMessage('assistant', '❌ Failed to generate questions. Please try again.');
  }
}

// Display suggested questions as clickable buttons
function displaySuggestedQuestions(questions) {
  const messagesContainer = document.getElementById('sider-messages');

  const questionsDiv = document.createElement('div');
  questionsDiv.className = 'sider-message sider-message-assistant';

  const questionsHTML = questions.map((q, index) => {
    return `<button class="suggested-question-btn" data-question="${q.replace(/"/g, '&quot;')}">${q}</button>`;
  }).join('');

  questionsDiv.innerHTML = `
    <div class="sider-message-content">
      <div class="sider-message-bubble">
        <strong>Suggested Questions:</strong>
      </div>
      <div class="suggested-questions-container">
        ${questionsHTML}
      </div>
    </div>
  `;

  messagesContainer.appendChild(questionsDiv);
  messagesContainer.scrollTop = messagesContainer.scrollHeight;

  // Add click handlers to question buttons
  questionsDiv.querySelectorAll('.suggested-question-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const question = btn.getAttribute('data-question');
      // Add to conversation history and send
      const inputField = document.getElementById('sider-input');
      inputField.value = question;
      setTimeout(() => sendMessage(), 100);
    });
  });
}

// Handle messages from popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'getPageContent') {
    sendResponse({ content: pageContent });
  }
});
