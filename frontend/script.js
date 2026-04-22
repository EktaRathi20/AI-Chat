const messagesContainer = document.getElementById("messages");
const userInput = document.getElementById("user-input");
const sendBtn = document.getElementById("send-btn");
const newChatBtn = document.getElementById("new-chat");
const toggleSidebar = document.getElementById("toggle-sidebar");
const sidebar = document.querySelector(".sidebar");

let conversationMessages = [];
let isStreaming = false;

// Auto-resize textarea
userInput.addEventListener("input", () => {
    userInput.style.height = "auto";
    userInput.style.height = Math.min(userInput.scrollHeight, 200) + "px";
    sendBtn.disabled = !userInput.value.trim() || isStreaming;
});

// Send on Enter (Shift+Enter for newline)
userInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        if (!sendBtn.disabled) sendMessage();
    }
});

sendBtn.addEventListener("click", sendMessage);

newChatBtn.addEventListener("click", () => {
    conversationMessages = [];
    messagesContainer.innerHTML = `
    <div class="welcome">
      <h2>How can I help you today?</h2>
    </div>`;
    userInput.focus();
});

toggleSidebar.addEventListener("click", () => {
    sidebar.classList.toggle("hidden");
});

function addMessage(role, content) {
    // Remove welcome screen
    const welcome = messagesContainer.querySelector(".welcome");
    if (welcome) welcome.remove();

    const msgDiv = document.createElement("div");
    msgDiv.className = `message ${role}`;
    msgDiv.innerHTML = `
    <div class="role">${role === "user" ? "You" : "Assistant"}</div>
    <div class="content">${escapeHtml(content)}</div>
  `;
    messagesContainer.appendChild(msgDiv);
    scrollToBottom();
    return msgDiv;
}

function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
}

function scrollToBottom() {
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

async function sendMessage() {
    const text = userInput.value.trim();
    if (!text || isStreaming) return;

    isStreaming = true;
    sendBtn.disabled = true;
    userInput.value = "";
    userInput.style.height = "auto";

    // Add user message
    addMessage("user", text);
    conversationMessages.push({ role: "user", content: text });

    // Create assistant message placeholder
    const assistantDiv = addMessage("assistant", "");
    const contentDiv = assistantDiv.querySelector(".content");
    contentDiv.classList.add("cursor-blink");

    let fullResponse = "";

    try {
        const response = await fetch("/api/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ messages: conversationMessages }),
        });

        if (!response.ok) {
            throw new Error(`Server error: ${response.status}`);
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n");
            buffer = lines.pop();

            for (const line of lines) {
                if (!line.startsWith("data: ")) continue;
                const data = line.slice(6).trim();

                if (data === "[DONE]") break;

                try {
                    const parsed = JSON.parse(data);
                    if (parsed.error) {
                        fullResponse += `\n[Error: ${parsed.error}]`;
                    } else if (parsed.message?.content) {
                        fullResponse += parsed.message.content;
                    }
                    contentDiv.textContent = fullResponse;
                    scrollToBottom();
                } catch {
                    // skip malformed chunks
                }
            }
        }

        conversationMessages.push({ role: "assistant", content: fullResponse });
    } catch (err) {
        fullResponse = `Error: ${err.message}. Make sure Ollama is running.`;
        contentDiv.textContent = fullResponse;
    } finally {
        contentDiv.classList.remove("cursor-blink");
        isStreaming = false;
        sendBtn.disabled = !userInput.value.trim();
        userInput.focus();
    }
}