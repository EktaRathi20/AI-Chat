package handler

import (
	"encoding/json"
	"fmt"
	"log"
	"net/http"

	"github.com/user/ai/internal/ollama"
)

type ChatHandler struct {
	OllamaClient *ollama.Client
}

type ChatRequestBody struct {
	Messages []ollama.Message `json:"messages"`
}

func NewChatHandler(client *ollama.Client) *ChatHandler {
	return &ChatHandler{OllamaClient: client}
}

func (h *ChatHandler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if r.Method == http.MethodOptions {
		w.WriteHeader(http.StatusOK)
		return
	}

	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req ChatRequestBody
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "invalid request body", http.StatusBadRequest)
		return
	}

	if len(req.Messages) == 0 {
		http.Error(w, "messages required", http.StatusBadRequest)
		return
	}

	// Set headers for SSE streaming
	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-cache")
	w.Header().Set("Connection", "keep-alive")

	flusher, ok := w.(http.Flusher)
	if !ok {
		http.Error(w, "streaming not supported", http.StatusInternalServerError)
		return
	}

	err := h.OllamaClient.ChatStream(req.Messages, func(chunk ollama.ChatResponseChunk) {
		data, err := json.Marshal(chunk)
		if err != nil {
			return
		}
		fmt.Fprintf(w, "data: %s\n\n", data)
		flusher.Flush()
	})

	if err != nil {
		log.Printf("ollama stream error: %v", err)
		fmt.Fprintf(w, "data: {\"error\": \"failed to get response from model\"}\n\n")
		flusher.Flush()
	}

	// Send done event
	fmt.Fprintf(w, "data: [DONE]\n\n")
	flusher.Flush()
}
