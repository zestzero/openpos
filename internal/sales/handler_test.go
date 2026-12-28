package sales

import (
	"bytes"
	"context"
	"encoding/json"
	"image"
	"image/png"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/zestzero/openpos/db/sqlc"
	"github.com/zestzero/openpos/internal/auth"
)

func TestHandler(t *testing.T) {
	t.Setenv("STORE_NAME", "Test Store")

	t.Run("cash payment returns receipt snapshot with change due", func(t *testing.T) {
		orderID := uuidPtr("11111111-1111-1111-1111-111111111111")
		queries := &fakeOrderStore{
			ordersByID: map[string]sqlc.Order{orderID.String(): {ID: orderID, TotalAmount: 1200}},
			itemsByOrderID: map[string][]sqlc.ListOrderItemsByOrderIDRow{
				orderID.String(): {{ID: uuidPtr("55555555-5555-5555-5555-555555555555"), OrderID: orderID, VariantID: uuidPtr("33333333-3333-3333-3333-333333333333"), Quantity: 1, UnitPrice: 1200, Subtotal: 1200}},
			},
			variantsByID: map[string]sqlc.Variant{
				"33333333-3333-3333-3333-333333333333": {ID: uuidPtr("33333333-3333-3333-3333-333333333333"), Name: "Tea"},
			},
		}
		h := NewHandler(NewService(queries, newFakeInventory(map[string]int64{"33333333-3333-3333-3333-333333333333": 10})))

		rec := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodPost, "/"+orderID.String()+"/payments", strings.NewReader(`{"method":"cash","tendered_amount":1500}`))
		h.Routes().ServeHTTP(rec, req)

		if rec.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d", rec.Code)
		}
		var envelope struct {
			Data struct {
				StoreName      string `json:"store_name"`
				OrderID        string `json:"order_id"`
				PaymentMethod  string `json:"payment_method"`
				TenderedAmount int64  `json:"tendered_amount"`
				ChangeDue      int64  `json:"change_due"`
			} `json:"data"`
		}
		if err := json.Unmarshal(rec.Body.Bytes(), &envelope); err != nil {
			t.Fatalf("invalid response JSON: %v", err)
		}
		if envelope.Data.StoreName != "Test Store" || envelope.Data.ChangeDue != 300 || envelope.Data.PaymentMethod != "cash" {
			t.Fatalf("unexpected receipt payload: %+v", envelope.Data)
		}
	})

	t.Run("offline sync accepts payment details and persists a paid sale", func(t *testing.T) {
		orderID := uuidPtr("11111111-1111-1111-1111-111111111111")
		userID := "22222222-2222-2222-2222-222222222222"
		variantID := "33333333-3333-3333-3333-333333333333"
		queries := &fakeOrderStore{
			ordersByClientUUID: map[string]sqlc.Order{},
			ordersByID:         map[string]sqlc.Order{},
			itemsByOrderID:     map[string][]sqlc.ListOrderItemsByOrderIDRow{},
			variantsByID:       map[string]sqlc.Variant{variantID: {ID: uuidPtr(variantID), Name: "Tea"}},
			paymentByOrderID:   map[string]sqlc.Payment{},
			createOrderResult: sqlc.Order{
				ID: orderID, ClientUuid: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", UserID: uuidPtr(userID), Status: "completed", TotalAmount: 900, DiscountAmount: 100,
			},
		}
		h := NewHandler(NewService(queries, newFakeInventory(map[string]int64{variantID: 10})))
		body := `{"orders":[{"client_uuid":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","discount_amount":100,"items":[{"variant_id":"33333333-3333-3333-3333-333333333333","quantity":1,"unit_price":1000}],"payment":{"method":"cash","tendered_amount":1000}}]}`
		req := httptest.NewRequest(http.MethodPost, "/sync", strings.NewReader(body))
		req = req.WithContext(context.WithValue(req.Context(), auth.UserIDKey, userID))
		rec := httptest.NewRecorder()

		h.Routes().ServeHTTP(rec, req)

		if rec.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d: %s", rec.Code, rec.Body.String())
		}
		if queries.createOrderCalls != 1 || queries.createPaymentCalls != 1 {
			t.Fatalf("expected paid order writes, got orders=%d payments=%d", queries.createOrderCalls, queries.createPaymentCalls)
		}
	})

	t.Run("promptpay rejects tendered amounts that do not match the total", func(t *testing.T) {
		orderID := uuidPtr("11111111-1111-1111-1111-111111111111")
		queries := &fakeOrderStore{ordersByID: map[string]sqlc.Order{orderID.String(): {ID: orderID, TotalAmount: 1200}}}
		h := NewHandler(NewService(queries, newFakeInventory(nil)))

		rec := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodPost, "/"+orderID.String()+"/payments", strings.NewReader(`{"method":"promptpay","tendered_amount":1000}`))
		h.Routes().ServeHTTP(rec, req)

		if rec.Code != http.StatusBadRequest {
			t.Fatalf("expected 400, got %d", rec.Code)
		}
		if !strings.Contains(rec.Body.String(), ErrInvalidOrder.Error()) {
			t.Fatalf("expected invalid order error, got %q", rec.Body.String())
		}
	})

	t.Run("receipt fetch wraps data and missing orders map to not found", func(t *testing.T) {
		orderID := uuidPtr("11111111-1111-1111-1111-111111111111")
		missingOrderID := uuidPtr("22222222-2222-2222-2222-222222222222")
		queries := &fakeOrderStore{
			ordersByID: map[string]sqlc.Order{orderID.String(): {ID: orderID, TotalAmount: 1200}},
			itemsByOrderID: map[string][]sqlc.ListOrderItemsByOrderIDRow{
				orderID.String(): {{ID: uuidPtr("55555555-5555-5555-5555-555555555555"), OrderID: orderID, VariantID: uuidPtr("33333333-3333-3333-3333-333333333333"), Quantity: 1, UnitPrice: 1200, Subtotal: 1200}},
			},
			variantsByID: map[string]sqlc.Variant{
				"33333333-3333-3333-3333-333333333333": {ID: uuidPtr("33333333-3333-3333-3333-333333333333"), Name: "Tea"},
			},
			paymentByOrderID: map[string]sqlc.Payment{orderID.String(): {ID: uuidPtr("66666666-6666-6666-6666-666666666666"), OrderID: orderID, Method: "cash", TenderedAmount: 1500, ChangeDue: 300, PaidAt: timestamptzNow()}},
		}
		h := NewHandler(NewService(queries, newFakeInventory(nil)))

		rec := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodGet, "/"+orderID.String()+"/receipt", nil)
		h.Routes().ServeHTTP(rec, req)

		if rec.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d", rec.Code)
		}
		var envelope struct {
			Data struct {
				StoreName     string `json:"store_name"`
				OrderID       string `json:"order_id"`
				PaymentMethod string `json:"payment_method"`
				ChangeDue     int64  `json:"change_due"`
			} `json:"data"`
		}
		if err := json.Unmarshal(rec.Body.Bytes(), &envelope); err != nil {
			t.Fatalf("invalid response JSON: %v", err)
		}
		if envelope.Data.StoreName != "Test Store" || envelope.Data.OrderID != orderID.String() || envelope.Data.ChangeDue != 300 {
			t.Fatalf("unexpected receipt envelope: %+v", envelope.Data)
		}

		empty := httptest.NewRecorder()
		missingReq := httptest.NewRequest(http.MethodGet, "/"+missingOrderID.String()+"/receipt", nil)
		h.Routes().ServeHTTP(empty, missingReq)
		if empty.Code != http.StatusNotFound {
			t.Fatalf("expected 404 for missing order, got %d", empty.Code)
		}
	})
}

func TestTransferSlipAuthorizationAndRetention(t *testing.T) {
	orderID := uuidPtr("11111111-1111-1111-1111-111111111111")
	userID := "22222222-2222-2222-2222-222222222222"
	otherID := "33333333-3333-3333-3333-333333333333"
	reference := "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"
	order := sqlc.Order{ID: orderID, UserID: uuidPtr(userID), ClientUuid: reference, TotalAmount: 1200}
	var photo bytes.Buffer
	if err := png.Encode(&photo, image.NewRGBA(image.Rect(0, 0, 2, 2))); err != nil {
		t.Fatal(err)
	}
	queries := &fakeOrderStore{
		ordersByID:         map[string]sqlc.Order{orderID.String(): order},
		ordersByClientUUID: map[string]sqlc.Order{reference: order},
		paymentByOrderID:   map[string]sqlc.Payment{},
	}
	handler := NewHandler(NewService(queries, newFakeInventory(nil))).Routes()
	request := func(method, path, user, role string, body []byte) *httptest.ResponseRecorder {
		req := httptest.NewRequest(method, path, bytes.NewReader(body))
		ctx := context.WithValue(req.Context(), auth.UserIDKey, user)
		ctx = context.WithValue(ctx, auth.UserRoleKey, role)
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, req.WithContext(ctx))
		return rec
	}
	body, err := json.Marshal(paymentRequest{Method: "promptpay", TenderedAmount: 1200, TransferSlip: photo.Bytes()})
	if err != nil {
		t.Fatal(err)
	}
	paymentPath := "/" + orderID.String() + "/payments"
	if rec := request(http.MethodPost, paymentPath, otherID, "cashier", body); rec.Code != http.StatusForbidden {
		t.Fatalf("other cashier attached slip: %d", rec.Code)
	}
	for range 2 {
		rec := request(http.MethodPost, paymentPath, userID, "cashier", body)
		if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"has_transfer_slip":true`) {
			t.Fatalf("payment response: %d %s", rec.Code, rec.Body)
		}
	}
	if queries.createPaymentCalls != 1 {
		t.Fatalf("payment written %d times", queries.createPaymentCalls)
	}
	for _, tc := range []struct {
		user, role, key string
		want            int
	}{
		{userID, "cashier", orderID.String(), http.StatusOK},
		{otherID, "owner", reference, http.StatusOK},
		{otherID, "cashier", orderID.String(), http.StatusForbidden},
		{"", "", orderID.String(), http.StatusUnauthorized},
		{userID, "cashier", otherID, http.StatusNotFound},
	} {
		t.Run(tc.role+"/"+tc.user+"/"+tc.key, func(t *testing.T) {
			rec := request(http.MethodGet, "/"+tc.key+"/transfer-slip", tc.user, tc.role, nil)
			if rec.Code != tc.want || rec.Header().Get("Cache-Control") != "private, no-store" {
				t.Fatalf("got %d and cache policy %q, want %d and no-store", rec.Code, rec.Header().Get("Cache-Control"), tc.want)
			}
			if tc.want == http.StatusOK {
				var response struct{ Data TransferSlip }
				if err := json.Unmarshal(rec.Body.Bytes(), &response); err != nil || response.Data.ContentType != "image/png" || !bytes.Equal(response.Data.Photo, photo.Bytes()) {
					t.Fatalf("unexpected saved photo: %+v %v", response.Data, err)
				}
			}
		})
	}
}

func TestTransferSlipValidation(t *testing.T) {
	var photo bytes.Buffer
	if err := png.Encode(&photo, image.NewRGBA(image.Rect(0, 0, 1, 1))); err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct {
		name, method string
		photo        []byte
	}{
		{"empty", "promptpay", []byte{}},
		{"unsupported", "promptpay", []byte("<svg></svg>")},
		{"oversize", "promptpay", make([]byte, maxTransferSlipBytes+1)},
		{"cash", "cash", photo.Bytes()},
	} {
		t.Run(tc.name, func(t *testing.T) {
			if _, err := transferSlipContentType(tc.photo, tc.method); err != ErrInvalidTransferSlip {
				t.Fatalf("expected invalid slip, got %v", err)
			}
		})
	}
}

func TestOfflineTransferSlipSync(t *testing.T) {
	orderID := uuidPtr("11111111-1111-1111-1111-111111111111")
	userID := uuidPtr("22222222-2222-2222-2222-222222222222")
	variantID := uuidPtr("33333333-3333-3333-3333-333333333333")
	reference := "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"
	var photo bytes.Buffer
	if err := png.Encode(&photo, image.NewRGBA(image.Rect(0, 0, 1, 1))); err != nil {
		t.Fatal(err)
	}
	queries := &fakeOrderStore{
		ordersByClientUUID: map[string]sqlc.Order{},
		ordersByID:         map[string]sqlc.Order{},
		itemsByOrderID:     map[string][]sqlc.ListOrderItemsByOrderIDRow{},
		variantsByID:       map[string]sqlc.Variant{variantID.String(): {ID: variantID}},
		createOrderResult:  sqlc.Order{ID: orderID, ClientUuid: reference, UserID: userID, TotalAmount: 1200},
	}
	inventory := newFakeInventory(map[string]int64{variantID.String(): 10})
	handler := NewHandler(NewService(queries, inventory)).Routes()
	body, err := json.Marshal(syncOrdersRequest{Orders: []syncOrderRequest{{
		ClientUUID: reference,
		Items:      []orderItemInput{{VariantID: variantID.String(), Quantity: 1, UnitPrice: 1200}},
		Payment:    &paymentRequest{Method: "promptpay", TenderedAmount: 1200, TransferSlip: photo.Bytes()},
	}}})
	if err != nil {
		t.Fatal(err)
	}
	for range 2 {
		req := httptest.NewRequest(http.MethodPost, "/sync", bytes.NewReader(body))
		req = req.WithContext(context.WithValue(req.Context(), auth.UserIDKey, userID.String()))
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, req)
		if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"succeeded":1`) {
			t.Fatalf("sync response: %d %s", rec.Code, rec.Body)
		}
	}
	payment := queries.paymentByOrderID[orderID.String()]
	if queries.createOrderCalls != 1 || queries.createPaymentCalls != 1 ||
		!bytes.Equal(payment.SlipPhoto, photo.Bytes()) || payment.SlipContentType.String != "image/png" {
		t.Fatalf("expected one order and payment with saved evidence, got %d orders and %d payments", queries.createOrderCalls, queries.createPaymentCalls)
	}
}
