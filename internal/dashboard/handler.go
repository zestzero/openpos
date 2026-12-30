package dashboard

import (
	"context"
	"encoding/json"
	"net/http"

	"github.com/go-chi/chi/v5"
)

type summaryService interface {
	Summary(ctx context.Context) (Summary, error)
}

type Handler struct {
	service summaryService
}

func NewHandler(service summaryService) *Handler {
	return &Handler{service: service}
}

func (h *Handler) Routes() http.Handler {
	r := chi.NewRouter()
	r.Get("/summary", h.Summary)
	return r
}

type successResponse struct {
	Data Summary `json:"data"`
}

func (h *Handler) Summary(w http.ResponseWriter, r *http.Request) {
	payload, err := h.service.Summary(r.Context())
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(successResponse{Data: payload})
}
