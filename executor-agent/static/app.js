// Executor Agent Frontend
const USER_ID = `user_${Date.now()}`; // Simple user ID generation
let conversationHistory = [];
let sessionCreated = false;
let connectedApps = [];

// WebSocket for real-time updates
let ws = null;

function connectWebSocket() {
    const wsUrl = `ws://${window.location.host}/ws`;
    ws = new WebSocket(wsUrl);
    
    ws.onopen = () => {
        console.log('🔌 WebSocket connected');
    };
    
    ws.onmessage = (event) => {
        const message = JSON.parse(event.data);
        if (message.type === 'execution_complete') {
            handleExecutionComplete(message.data);
        }
    };
    
    ws.onclose = () => {
        console.log('🔌 WebSocket disconnected, reconnecting...');
        setTimeout(connectWebSocket, 1000);
    };
    
    ws.onerror = (error) => {
        console.error('WebSocket error:', error);
    };
}

function handleExecutionComplete(data) {
    // Display the action from TypeScript Executor in real-time
    console.log('📡 Received execution:', data);
    
    // Add user message with TypeScript Executor badge
    addMessage(data.user_message, 'user', null, data.user_id);
    
    // Add assistant response with tool calls
    addMessage(data.assistant_response, 'assistant', data.tool_calls);
    
    // Update connected apps
    if (data.connected_apps) {
        connectedApps = data.connected_apps;
        updateToolkitBadges(null, connectedApps);
    }
}

// DOM elements
const messagesDiv = document.getElementById('messages');
const messageInput = document.getElementById('messageInput');
const sendBtn = document.getElementById('sendBtn');
const statusDiv = document.getElementById('status');
const toolkitsGrid = document.getElementById('toolkits-grid');

// Initialize session on page load
async function initializeSession() {
    showStatus('Creating session...', false);

    try {
        const response = await fetch('/api/session/create', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ user_id: USER_ID })
        });

        if (!response.ok) {
            throw new Error('Failed to create session');
        }

        const data = await response.json();
        sessionCreated = true;
        connectedApps = data.connected_apps || [];

        // Update toolkit badges with connection status
        updateToolkitBadges(data.toolkits, connectedApps);

        showStatus(`✅ Session ready! ${data.toolkits.length} toolkits available. ${connectedApps.length} apps connected.`, false);

        // Enable input
        messageInput.disabled = false;
        sendBtn.disabled = false;
        messageInput.focus();

        // Hide status after 3 seconds
        setTimeout(() => {
            statusDiv.classList.remove('visible');
        }, 3000);

    } catch (error) {
        showStatus(`❌ Error: ${error.message}`, true);
    }
}

// Show status message
function showStatus(message, isError = false) {
    statusDiv.textContent = message;
    statusDiv.classList.add('visible');
    if (isError) {
        statusDiv.classList.add('error');
    } else {
        statusDiv.classList.remove('error');
    }
}

// Add message to chat
function addMessage(content, role = 'user', toolCalls = null, userId = null) {
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${role}`;

    // Add user ID badge if this is from a different user (TypeScript Executor)
    if (userId && userId !== USER_ID) {
        const badge = document.createElement('div');
        badge.className = 'user-badge';
        badge.textContent = `🤖 TypeScript Executor`;
        badge.style.cssText = 'font-size: 0.8em; color: #666; margin-bottom: 4px;';
        messageDiv.appendChild(badge);
    }

    const textNode = document.createElement('div');
    textNode.textContent = content;
    messageDiv.appendChild(textNode);

    // Add tool call info if present (now showing actual API calls)
    if (toolCalls && toolCalls.length > 0) {
        toolCalls.forEach(tool => {
            // Skip meta tools like COMPOSIO_SEARCH_TOOLS, COMPOSIO_MANAGE_CONNECTIONS
            if (tool.tool_slug && tool.tool_slug.startsWith('COMPOSIO_')) {
                return;
            }

            const toolDiv = document.createElement('div');
            toolDiv.className = 'tool-call';

            // Format: toolkit.action (e.g., "github.create_issue")
            const toolkit = tool.toolkit || 'unknown';
            const action = tool.tool_slug ?
                tool.tool_slug.replace(toolkit.toUpperCase() + '_', '').toLowerCase().replace(/_/g, '.') :
                'unknown';

            toolDiv.textContent = `🔧 ${toolkit}.${action}`;
            messageDiv.appendChild(toolDiv);
        });
    }

    messagesDiv.appendChild(messageDiv);
    messagesDiv.scrollTop = messagesDiv.scrollHeight;
}

// Send message
async function sendMessage() {
    const message = messageInput.value.trim();
    if (!message) return;

    // Disable input while processing
    messageInput.disabled = true;
    sendBtn.disabled = true;
    sendBtn.innerHTML = '<span class="loading"></span>';

    // Add user message to UI
    addMessage(message, 'user');
    messageInput.value = '';

    try {
        const response = await fetch('/api/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                user_id: USER_ID,
                message: message,
                conversation_history: conversationHistory
            })
        });

        if (!response.ok) {
            throw new Error('Failed to send message');
        }

        const data = await response.json();

        // Add assistant response
        addMessage(data.response, 'assistant', data.tool_calls);

        // Update connection status if returned
        if (data.connected_apps) {
            connectedApps = data.connected_apps;
            // Refresh toolkit badges with updated connection status
            const toolkits = document.getElementById('toolkits-grid').dataset.toolkits;
            if (toolkits) {
                updateToolkitBadges(JSON.parse(toolkits), connectedApps);
            }
        }

        // Update conversation history
        conversationHistory.push(
            { role: 'user', content: message },
            { role: 'assistant', content: data.response }
        );

    } catch (error) {
        addMessage(`Error: ${error.message}`, 'system');
    } finally {
        // Re-enable input
        messageInput.disabled = false;
        sendBtn.disabled = false;
        sendBtn.textContent = 'Send';
        messageInput.focus();
    }
}

// Update toolkit badges with connection status
function updateToolkitBadges(toolkits, connectedApps) {
    if (!toolkitsGrid) return;

    const toolkitEmojis = {
        slack: '💬',
        gmail: '📧',
        notion: '📝',
        discord: '🎮',
        googlecalendar: '📅',
        googledocs: '📄',
        googlesheets: '📊',
        googledrive: '📁',
        composio_search: '🔍',
        github: '🐙',
    };

    // Store toolkits for later updates
    toolkitsGrid.dataset.toolkits = JSON.stringify(toolkits);

    // Clear existing badges
    toolkitsGrid.innerHTML = '';

    // Create badges for each toolkit
    toolkits.forEach(toolkit => {
        const isConnected = connectedApps.includes(toolkit.toLowerCase());
        const emoji = toolkitEmojis[toolkit.toLowerCase()] || '🔧';
        const displayName = toolkit.replace('google', 'Google ').replace('composio_search', 'Search');

        const badge = document.createElement('div');
        badge.className = `toolkit-badge ${isConnected ? 'connected' : 'not-connected'}`;
        badge.innerHTML = `${emoji} ${displayName}${isConnected ? ' ✓' : ''}`;
        toolkitsGrid.appendChild(badge);
    });
}

// Connections are now handled automatically by Claude via COMPOSIO_MANAGE_CONNECTIONS

// Event listeners
sendBtn.addEventListener('click', sendMessage);

messageInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
    }
});

// Initialize on load
connectWebSocket();
initializeSession();
/* Cache buster: 1761495796 */
