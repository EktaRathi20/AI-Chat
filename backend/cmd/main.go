package main

import (
	"log"
	"net/http"
	"os"

	"github.com/user/ai/internal/handler"
	"github.com/user/ai/internal/ollama"
)

func main() {
	model := os.Getenv("OLLAMA_MODEL")
	if model == "" {
		model = "llama3.2"
	}

	client := ollama.NewClient(model)
	chatHandler := handler.NewChatHandler(client)

	mux := http.NewServeMux()

	// Serve frontend static files
	frontendDir := "../frontend"
	mux.Handle("/", http.FileServer(http.Dir(frontendDir)))

	// API routes
	mux.Handle("/api/chat", chatHandler)

	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}

	log.Printf("Server starting on :%s (model: %s)", port, model)
	if err := http.ListenAndServe(":"+port, corsMiddleware(mux)); err != nil {
		log.Fatal(err)
	}
}

func corsMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type")

		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusOK)
			return
		}

		next.ServeHTTP(w, r)
	})
}
