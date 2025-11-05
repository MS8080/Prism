const { invoke } = window.__TAURI__.tauri;
const { open } = window.__TAURI__.dialog;

// Application State
const state = {
    currentConversationId: null,
    conversations: [],
    apiKey: null,
    attachedFiles: [],
    isLoading: false,
};

// DOM Elements
const elements = {
    messagesContainer: document.getElementById('messagesContainer'),
    messageInput: document.getElementById('messageInput'),
    sendBtn: document.getElementById('sendBtn'),
    attachBtn: document.getElementById('attachBtn'),
    fileAttachments: document.getElementById('fileAttachments'),
    conversationsList: document.getElementById('conversationsList'),
    newChatBtn: document.getElementById('newChatBtn'),
    settingsBtn: document.getElementById('settingsBtn'),
    settingsModal: document.getElementById('settingsModal'),
    closeSettingsBtn: document.getElementById('closeSettingsBtn'),
    saveSettingsBtn: document.getElementById('saveSettingsBtn'),
    apiKeyInput: document.getElementById('apiKeyInput'),
    modelSelector: document.getElementById('modelSelector'),
    welcomeMessage: document.getElementById('welcomeMessage'),
};

// Initialize Application
async function init() {
    setupEventListeners();
    await loadApiKey();
    await loadConversations();

    // Configure marked for markdown rendering
    marked.setOptions({
        breaks: true,
        gfm: true,
        highlight: function(code, lang) {
            if (lang && hljs.getLanguage(lang)) {
                try {
                    return hljs.highlight(code, { language: lang }).value;
                } catch (err) {}
            }
            return hljs.highlightAuto(code).value;
        }
    });
}

// Event Listeners
function setupEventListeners() {
    // Send message
    elements.sendBtn.addEventListener('click', handleSendMessage);
    elements.messageInput.addEventListener('keydown', handleInputKeydown);

    // Auto-resize textarea
    elements.messageInput.addEventListener('input', autoResizeTextarea);

    // File attachment
    elements.attachBtn.addEventListener('click', handleAttachFile);

    // Conversations
    elements.newChatBtn.addEventListener('click', startNewChat);

    // Settings
    elements.settingsBtn.addEventListener('click', openSettings);
    elements.closeSettingsBtn.addEventListener('click', closeSettings);
    elements.saveSettingsBtn.addEventListener('click', saveSettings);

    // Close modal on backdrop click
    elements.settingsModal.addEventListener('click', (e) => {
        if (e.target === elements.settingsModal) {
            closeSettings();
        }
    });

    // Keyboard shortcuts
    document.addEventListener('keydown', handleGlobalKeyboard);
}

// Keyboard Handlers
function handleInputKeydown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSendMessage();
    }
}

function handleGlobalKeyboard(e) {
    const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0;
    const modKey = isMac ? e.metaKey : e.ctrlKey;

    if (modKey && e.key === 'n') {
        e.preventDefault();
        startNewChat();
    } else if (modKey && e.key === 'k') {
        e.preventDefault();
        elements.modelSelector.focus();
    } else if (modKey && e.key === 'o') {
        e.preventDefault();
        handleAttachFile();
    }
}

// Auto-resize textarea
function autoResizeTextarea() {
    elements.messageInput.style.height = 'auto';
    elements.messageInput.style.height = elements.messageInput.scrollHeight + 'px';
}

// API Key Management
async function loadApiKey() {
    try {
        const key = await invoke('load_api_key');
        state.apiKey = key;
        elements.apiKeyInput.value = key;
    } catch (err) {
        console.log('No API key found');
    }
}

async function saveSettings() {
    const apiKey = elements.apiKeyInput.value.trim();

    if (!apiKey) {
        showError('Please enter an API key');
        return;
    }

    try {
        await invoke('save_api_key', { apiKey });
        state.apiKey = apiKey;
        closeSettings();
        showNotification('Settings saved successfully');
    } catch (err) {
        showError('Failed to save settings: ' + err);
    }
}

// Settings Modal
function openSettings() {
    elements.settingsModal.classList.add('active');
    elements.apiKeyInput.focus();
}

function closeSettings() {
    elements.settingsModal.classList.remove('active');
}

// Conversation Management
async function loadConversations() {
    try {
        const conversations = await invoke('load_conversations');
        state.conversations = conversations;
        renderConversationsList();

        // Load the most recent conversation if exists
        if (conversations.length > 0 && !state.currentConversationId) {
            loadConversation(conversations[0].id);
        }
    } catch (err) {
        console.error('Failed to load conversations:', err);
    }
}

function renderConversationsList() {
    elements.conversationsList.innerHTML = '';

    state.conversations.forEach(conv => {
        const div = document.createElement('div');
        div.className = 'conversation-item';
        if (conv.id === state.currentConversationId) {
            div.classList.add('active');
        }

        const title = document.createElement('div');
        title.className = 'conversation-title';
        title.textContent = conv.title;

        const time = document.createElement('div');
        time.className = 'conversation-time';
        time.textContent = formatTimestamp(conv.updated_at);

        div.appendChild(title);
        div.appendChild(time);

        div.addEventListener('click', () => loadConversation(conv.id));

        elements.conversationsList.appendChild(div);
    });
}

function loadConversation(conversationId) {
    const conversation = state.conversations.find(c => c.id === conversationId);
    if (!conversation) return;

    state.currentConversationId = conversationId;
    renderConversationsList();
    renderMessages(conversation.messages);
}

function startNewChat() {
    state.currentConversationId = null;
    state.attachedFiles = [];
    elements.messagesContainer.innerHTML = '<div class="welcome-message" id="welcomeMessage"><h1>Welcome to Prism</h1><p>Start a conversation with Claude</p></div>';
    elements.welcomeMessage = elements.messagesContainer.querySelector('.welcome-message');
    elements.messageInput.value = '';
    elements.fileAttachments.innerHTML = '';
    renderConversationsList();
}

function generateConversationId() {
    return Date.now().toString(36) + Math.random().toString(36).substr(2);
}

function generateTitle(firstMessage) {
    // Take first 50 characters of the first message as title
    const text = firstMessage.substring(0, 50);
    return text.length < firstMessage.length ? text + '...' : text;
}

// Message Rendering
function renderMessages(messages) {
    elements.messagesContainer.innerHTML = '';

    messages.forEach(msg => {
        if (msg.role === 'user' || msg.role === 'assistant') {
            appendMessage(msg.role, msg.content);
        }
    });

    scrollToBottom();
}

function appendMessage(role, content) {
    // Hide welcome message
    if (elements.welcomeMessage) {
        elements.welcomeMessage.style.display = 'none';
    }

    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${role}`;

    const bubble = document.createElement('div');
    bubble.className = 'message-bubble';

    const contentDiv = document.createElement('div');
    contentDiv.className = 'message-content';

    // Extract text and files from content blocks
    let textContent = '';
    const files = [];

    content.forEach(block => {
        if (block.type === 'text') {
            textContent += block.text;
        } else if (block.type === 'image') {
            files.push({
                type: 'image',
                data: block.source.data,
                mediaType: block.source.media_type
            });
        } else if (block.type === 'document') {
            files.push({
                type: 'document',
                mediaType: block.source.media_type
            });
        }
    });

    // Render text with markdown
    if (textContent) {
        contentDiv.innerHTML = marked.parse(textContent);
    }

    bubble.appendChild(contentDiv);

    // Render files
    if (files.length > 0) {
        const filesDiv = document.createElement('div');
        filesDiv.className = 'message-files';

        files.forEach(file => {
            if (file.type === 'image') {
                const img = document.createElement('img');
                img.className = 'message-file-image';
                img.src = `data:${file.mediaType};base64,${file.data}`;
                filesDiv.appendChild(img);
            } else if (file.type === 'document') {
                const fileDiv = document.createElement('div');
                fileDiv.className = 'message-file';
                fileDiv.textContent = file.mediaType.includes('pdf') ? 'PDF Document' : 'Document';
                filesDiv.appendChild(fileDiv);
            }
        });

        bubble.appendChild(filesDiv);
    }

    messageDiv.appendChild(bubble);
    elements.messagesContainer.appendChild(messageDiv);
    scrollToBottom();
}

function showThinkingIndicator() {
    const thinkingDiv = document.createElement('div');
    thinkingDiv.className = 'message assistant';
    thinkingDiv.id = 'thinking-indicator';

    const indicator = document.createElement('div');
    indicator.className = 'thinking-indicator';
    indicator.textContent = 'Thinking...';

    thinkingDiv.appendChild(indicator);
    elements.messagesContainer.appendChild(thinkingDiv);
    scrollToBottom();
}

function removeThinkingIndicator() {
    const indicator = document.getElementById('thinking-indicator');
    if (indicator) {
        indicator.remove();
    }
}

// File Handling
async function handleAttachFile() {
    try {
        const selected = await open({
            multiple: true,
            filters: [{
                name: 'Supported Files',
                extensions: [
                    'png', 'jpg', 'jpeg', 'gif', 'webp',
                    'pdf',
                    'txt', 'md',
                    'js', 'ts', 'py', 'rs', 'java', 'c', 'cpp', 'go', 'rb', 'php', 'swift', 'kt',
                    'json', 'xml', 'csv', 'html', 'css'
                ]
            }]
        });

        if (selected) {
            const files = Array.isArray(selected) ? selected : [selected];

            for (const filePath of files) {
                await attachFile(filePath);
            }
        }
    } catch (err) {
        console.error('Failed to open file:', err);
        showError('Failed to open file');
    }
}

async function attachFile(filePath) {
    try {
        const fileData = await invoke('read_file_as_base64', { filePath });

        // Check file size (max 5MB for images, 10MB for documents)
        const maxSize = fileData.mime_type.startsWith('image/') ? 5 * 1024 * 1024 : 10 * 1024 * 1024;

        if (fileData.size > maxSize) {
            showError(`File ${fileData.name} is too large. Maximum size is ${maxSize / 1024 / 1024}MB`);
            return;
        }

        state.attachedFiles.push(fileData);
        renderAttachedFiles();
    } catch (err) {
        console.error('Failed to attach file:', err);
        showError('Failed to attach file: ' + err);
    }
}

function renderAttachedFiles() {
    elements.fileAttachments.innerHTML = '';

    state.attachedFiles.forEach((file, index) => {
        const fileDiv = document.createElement('div');
        fileDiv.className = 'file-attachment';

        // Show preview for images
        if (file.mime_type.startsWith('image/')) {
            const preview = document.createElement('img');
            preview.className = 'file-attachment-preview';
            preview.src = `data:${file.mime_type};base64,${file.data}`;
            fileDiv.appendChild(preview);
        }

        const info = document.createElement('div');
        info.className = 'file-attachment-info';

        const name = document.createElement('div');
        name.className = 'file-attachment-name';
        name.textContent = file.name;

        const size = document.createElement('div');
        size.className = 'file-attachment-size';
        size.textContent = formatFileSize(file.size);

        info.appendChild(name);
        info.appendChild(size);
        fileDiv.appendChild(info);

        const removeBtn = document.createElement('button');
        removeBtn.className = 'file-attachment-remove';
        removeBtn.textContent = 'Remove';
        removeBtn.addEventListener('click', () => removeAttachedFile(index));

        fileDiv.appendChild(removeBtn);
        elements.fileAttachments.appendChild(fileDiv);
    });
}

function removeAttachedFile(index) {
    state.attachedFiles.splice(index, 1);
    renderAttachedFiles();
}

// Message Sending
async function handleSendMessage() {
    if (state.isLoading) return;

    const text = elements.messageInput.value.trim();

    if (!text && state.attachedFiles.length === 0) return;

    if (!state.apiKey) {
        showError('Please set your API key in Settings');
        openSettings();
        return;
    }

    state.isLoading = true;
    elements.sendBtn.disabled = true;

    try {
        // Create user message content
        const userContent = [];

        if (text) {
            userContent.push({
                type: 'text',
                text: text
            });
        }

        // Add attached files
        state.attachedFiles.forEach(file => {
            if (file.mime_type.startsWith('image/')) {
                userContent.push({
                    type: 'image',
                    source: {
                        type: 'base64',
                        media_type: file.mime_type,
                        data: file.data
                    }
                });
            } else if (file.mime_type === 'application/pdf') {
                userContent.push({
                    type: 'document',
                    source: {
                        type: 'base64',
                        media_type: file.mime_type,
                        data: file.data
                    }
                });
            } else {
                // For text files, decode and add as text
                try {
                    const decoded = atob(file.data);
                    userContent.push({
                        type: 'text',
                        text: `File: ${file.name}\n\`\`\`\n${decoded}\n\`\`\``
                    });
                } catch (e) {
                    console.error('Failed to decode text file:', e);
                }
            }
        });

        const userMessage = {
            role: 'user',
            content: userContent
        };

        // Get or create conversation
        let conversation;
        if (state.currentConversationId) {
            conversation = state.conversations.find(c => c.id === state.currentConversationId);
        }

        if (!conversation) {
            conversation = {
                id: generateConversationId(),
                title: generateTitle(text || 'New conversation'),
                messages: [],
                created_at: Date.now(),
                updated_at: Date.now()
            };
            state.conversations.unshift(conversation);
            state.currentConversationId = conversation.id;
        }

        conversation.messages.push(userMessage);
        conversation.updated_at = Date.now();

        // Display user message
        appendMessage('user', userContent);

        // Clear input
        elements.messageInput.value = '';
        elements.messageInput.style.height = 'auto';
        state.attachedFiles = [];
        renderAttachedFiles();

        // Show thinking indicator
        showThinkingIndicator();

        // Send to API
        const response = await invoke('send_message', {
            apiKey: state.apiKey,
            messages: conversation.messages
        });

        // Remove thinking indicator
        removeThinkingIndicator();

        // Create assistant message
        const assistantMessage = {
            role: 'assistant',
            content: [{
                type: 'text',
                text: response
            }]
        };

        conversation.messages.push(assistantMessage);
        conversation.updated_at = Date.now();

        // Display assistant message
        appendMessage('assistant', assistantMessage.content);

        // Save conversation
        await invoke('save_conversation', { conversation });

        // Update conversations list
        renderConversationsList();

    } catch (err) {
        console.error('Failed to send message:', err);
        removeThinkingIndicator();
        showError('Failed to send message: ' + err);
    } finally {
        state.isLoading = false;
        elements.sendBtn.disabled = false;
        elements.messageInput.focus();
    }
}

// Utility Functions
function scrollToBottom() {
    elements.messagesContainer.scrollTop = elements.messagesContainer.scrollHeight;
}

function formatTimestamp(timestamp) {
    const date = new Date(timestamp);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;

    return date.toLocaleDateString();
}

function formatFileSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

function showError(message) {
    // Create error element
    const errorDiv = document.createElement('div');
    errorDiv.className = 'error-message';
    errorDiv.textContent = message;

    // Insert at top of messages container
    elements.messagesContainer.insertBefore(errorDiv, elements.messagesContainer.firstChild);

    // Remove after 5 seconds
    setTimeout(() => {
        errorDiv.remove();
    }, 5000);
}

function showNotification(message) {
    console.log('Notification:', message);
    // Could be expanded with a proper notification UI
}

// Initialize on load
window.addEventListener('DOMContentLoaded', init);
