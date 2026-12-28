package sales

import (
	"context"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/zestzero/openpos/db/sqlc"
	"github.com/zestzero/openpos/internal/inventory"
)

var (
	ErrInvalidOrder      = errors.New("invalid order")
	ErrInsufficientStock = errors.New("insufficient stock")
	ErrOrderNotFound     = errors.New("order not found")
)

type orderStore interface {
	CreateOrder(context.Context, sqlc.CreateOrderParams) (sqlc.Order, error)
	CreateOrderItem(context.Context, sqlc.CreateOrderItemParams) (sqlc.CreateOrderItemRow, error)
	CreatePayment(context.Context, sqlc.CreatePaymentParams) (sqlc.Payment, error)
	GetOrderByClientUUID(context.Context, string) (sqlc.Order, error)
	GetOrderByID(context.Context, pgtype.UUID) (sqlc.Order, error)
	GetPaymentByOrderID(context.Context, pgtype.UUID) (sqlc.Payment, error)
	GetVariant(context.Context, pgtype.UUID) (sqlc.Variant, error)
	ListOrderItemsByOrderID(context.Context, pgtype.UUID) ([]sqlc.ListOrderItemsByOrderIDRow, error)
}

type txOrderStore interface {
	orderStore
	WithTx(pgx.Tx) orderStore
}

type inventoryGateway interface {
	GetStockLevel(context.Context, string) (inventory.StockLevel, error)
	DeductStock(context.Context, string, int64, string) (inventory.LedgerEntry, error)
}

type txInventoryGateway interface {
	inventoryGateway
	WithTx(pgx.Tx) inventoryGateway
}

type txStarter interface {
	BeginTx(context.Context, pgx.TxOptions) (pgx.Tx, error)
}

type Service struct {
	queries   orderStore
	inventory inventoryGateway
	pool      txStarter
}

type sqlcOrderStore struct {
	*sqlc.Queries
}

func NewOrderStore(queries *sqlc.Queries) orderStore {
	return sqlcOrderStore{Queries: queries}
}

func (s sqlcOrderStore) WithTx(tx pgx.Tx) orderStore {
	return sqlcOrderStore{Queries: s.Queries.WithTx(tx)}
}

func (s sqlcOrderStore) CreateOrder(ctx context.Context, arg sqlc.CreateOrderParams) (sqlc.Order, error) {
	row, err := s.Queries.CreateOrder(ctx, arg)
	if err != nil {
		return sqlc.Order{}, err
	}
	return row, nil
}

func (s sqlcOrderStore) GetOrderByClientUUID(ctx context.Context, clientUUID string) (sqlc.Order, error) {
	row, err := s.Queries.GetOrderByClientUUID(ctx, clientUUID)
	if err != nil {
		return sqlc.Order{}, err
	}
	return row, nil
}

func (s sqlcOrderStore) GetOrderByID(ctx context.Context, id pgtype.UUID) (sqlc.Order, error) {
	row, err := s.Queries.GetOrderByID(ctx, id)
	if err != nil {
		return sqlc.Order{}, err
	}
	return row, nil
}

type sqlcInventoryGateway struct {
	*inventory.Service
}

func NewInventoryGateway(service *inventory.Service) inventoryGateway {
	return sqlcInventoryGateway{Service: service}
}

func (s sqlcInventoryGateway) WithTx(tx pgx.Tx) inventoryGateway {
	return sqlcInventoryGateway{Service: s.Service.WithTx(tx)}
}

func NewService(queries orderStore, inventoryService inventoryGateway) *Service {
	return &Service{queries: queries, inventory: inventoryService}
}

func (s *Service) SetPool(pool *pgxpool.Pool) {
	s.pool = pool
}

type CreateOrderInput struct {
	ClientUUID     string
	UserID         string
	DiscountAmount int64
	Items          []OrderItemInput
}

type OrderItemInput struct {
	VariantID string
	Quantity  int32
	UnitPrice int64
}

type Order struct {
	ID             string      `json:"id"`
	ClientUUID     string      `json:"client_uuid"`
	UserID         string      `json:"user_id"`
	Status         string      `json:"status"`
	DiscountAmount int64       `json:"discount_amount"`
	TotalAmount    int64       `json:"total_amount"`
	Items          []OrderItem `json:"items"`
	CreatedAt      string      `json:"created_at"`
	UpdatedAt      string      `json:"updated_at"`
	Created        bool        `json:"-"`
}

type OrderItem struct {
	ID        string `json:"id"`
	OrderID   string `json:"order_id"`
	VariantID string `json:"variant_id"`
	Quantity  int32  `json:"quantity"`
	UnitPrice int64  `json:"unit_price"`
	Subtotal  int64  `json:"subtotal"`
	CreatedAt string `json:"created_at"`
}

type Payment struct {
	ID             string `json:"id"`
	OrderID        string `json:"order_id"`
	Method         string `json:"method"`
	TenderedAmount int64  `json:"tendered_amount"`
	ChangeDue      int64  `json:"change_due"`
	PaidAt         string `json:"paid_at"`
	CreatedAt      string `json:"created_at"`
}

type ReceiptSnapshot struct {
	HasTransferSlip bool          `json:"has_transfer_slip,omitempty"`
	StoreName       string        `json:"store_name"`
	PaidAt          string        `json:"paid_at"`
	OrderID         string        `json:"order_id"`
	Items           []ReceiptItem `json:"items"`
	DiscountAmount  int64         `json:"discount_amount"`
	TotalAmount     int64         `json:"total_amount"`
	PaymentMethod   string        `json:"payment_method"`
	TenderedAmount  int64         `json:"tendered_amount"`
	ChangeDue       int64         `json:"change_due"`
}

type ReceiptItem struct {
	Name      string `json:"name"`
	Quantity  int32  `json:"quantity"`
	UnitPrice int64  `json:"unit_price"`
	Subtotal  int64  `json:"subtotal"`
}

type CompletePaymentInput struct {
	UserID         string
	TransferSlip   []byte
	OrderID        string
	Method         string
	TenderedAmount int64
	StoreName      string
}

type SyncOrderInput struct {
	Order     CreateOrderInput
	Payment   *SyncPaymentInput
	StoreName string
}

type SyncPaymentInput struct {
	TransferSlip   []byte
	Method         string
	TenderedAmount int64
}

type SyncResult struct {
	Processed int         `json:"processed"`
	Succeeded int         `json:"succeeded"`
	Failed    int         `json:"failed"`
	Errors    []SyncError `json:"errors"`
}

type SyncError struct {
	ClientUUID string `json:"client_uuid"`
	Error      string `json:"error"`
}

func (s *Service) CreateOrder(ctx context.Context, input CreateOrderInput) (*Order, error) {
	if err := validateCreateOrderInput(input); err != nil {
		return nil, err
	}

	if existing, err := s.queries.GetOrderByClientUUID(ctx, input.ClientUUID); err == nil {
		return s.loadOrder(ctx, existing, false)
	} else if !errors.Is(err, pgx.ErrNoRows) {
		return nil, fmt.Errorf("checking existing order: %w", err)
	}

	for _, item := range input.Items {
		stock, err := s.inventory.GetStockLevel(ctx, item.VariantID)
		if err != nil {
			return nil, fmt.Errorf("checking stock for %s: %w", item.VariantID, err)
		}
		if stock.StockLevel < int64(item.Quantity) {
			return nil, ErrInsufficientStock
		}
	}

	itemsTotal := totalFor(input.Items)
	if input.DiscountAmount < 0 || input.DiscountAmount > itemsTotal {
		return nil, ErrInvalidOrder
	}
	totalAmount := itemsTotal - input.DiscountAmount

	if s.pool == nil {
		return s.createOrderWithStores(ctx, s.queries, s.inventory, input, totalAmount, true)
	}

	tx, err := s.pool.BeginTx(ctx, pgx.TxOptions{})
	if err != nil {
		return nil, fmt.Errorf("begin transaction: %w", err)
	}
	defer func() {
		if tx != nil {
			_ = tx.Rollback(ctx)
		}
	}()

	txQueries, ok := s.queries.(txOrderStore)
	if !ok {
		return nil, fmt.Errorf("order store does not support transactions")
	}
	txInventory, ok := s.inventory.(txInventoryGateway)
	if !ok {
		return nil, fmt.Errorf("inventory store does not support transactions")
	}

	order, err := s.createOrderWithStores(ctx, txQueries.WithTx(tx), txInventory.WithTx(tx), input, totalAmount, true)
	if err != nil {
		return nil, err
	}
	if tx != nil {
		if err := tx.Commit(ctx); err != nil {
			return nil, fmt.Errorf("commit transaction: %w", err)
		}
	}
	return order, nil
}

func (s *Service) SyncOrders(ctx context.Context, inputs []CreateOrderInput) (SyncResult, error) {
	result := SyncResult{Processed: len(inputs), Errors: []SyncError{}}
	for _, input := range inputs {
		order, err := s.CreateOrder(ctx, input)
		if err != nil {
			result.Failed++
			result.Errors = append(result.Errors, SyncError{ClientUUID: input.ClientUUID, Error: err.Error()})
			continue
		}
		if order != nil {
			result.Succeeded++
		}
	}
	return result, nil
}

func (s *Service) SyncPaidOrders(ctx context.Context, inputs []SyncOrderInput) (SyncResult, error) {
	result := SyncResult{Processed: len(inputs), Errors: []SyncError{}}
	for _, input := range inputs {
		if err := s.syncPaidOrder(ctx, input); err != nil {
			result.Failed++
			result.Errors = append(result.Errors, SyncError{ClientUUID: input.Order.ClientUUID, Error: err.Error()})
			continue
		}
		result.Succeeded++
	}
	return result, nil
}

func (s *Service) syncPaidOrder(ctx context.Context, input SyncOrderInput) error {
	if input.Payment == nil {
		_, err := s.CreateOrder(ctx, input.Order)
		return err
	}
	if err := validateCreateOrderInput(input.Order); err != nil {
		return err
	}

	if _, err := transferSlipContentType(input.Payment.TransferSlip, input.Payment.Method); err != nil {
		return err
	}

	if s.pool == nil {
		order, err := s.CreateOrder(ctx, input.Order)
		if err != nil {
			return err
		}
		_, err = s.completePaymentWithStore(ctx, s.queries, order.ID, CompletePaymentInput{
			OrderID: order.ID, Method: input.Payment.Method, TenderedAmount: input.Payment.TenderedAmount, StoreName: input.StoreName,
			UserID: input.Order.UserID, TransferSlip: input.Payment.TransferSlip,
		})
		return err
	}

	tx, err := s.pool.BeginTx(ctx, pgx.TxOptions{})
	if err != nil {
		return fmt.Errorf("begin paid order transaction: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	txQueries, ok := s.queries.(txOrderStore)
	if !ok {
		return fmt.Errorf("order store does not support transactions")
	}
	txInventory, ok := s.inventory.(txInventoryGateway)
	if !ok {
		return fmt.Errorf("inventory store does not support transactions")
	}
	store := txQueries.WithTx(tx)
	stock := txInventory.WithTx(tx)

	var order *Order
	existing, lookupErr := store.GetOrderByClientUUID(ctx, input.Order.ClientUUID)
	if lookupErr == nil {
		order, err = s.loadOrderWithStore(ctx, store, existing, false)
	} else if !errors.Is(lookupErr, pgx.ErrNoRows) {
		return fmt.Errorf("checking existing paid order: %w", lookupErr)
	} else {
		for _, item := range input.Order.Items {
			level, stockErr := stock.GetStockLevel(ctx, item.VariantID)
			if stockErr != nil {
				return fmt.Errorf("checking stock for %s: %w", item.VariantID, stockErr)
			}
			if level.StockLevel < int64(item.Quantity) {
				return ErrInsufficientStock
			}
		}
		itemsTotal := totalFor(input.Order.Items)
		if input.Order.DiscountAmount < 0 || input.Order.DiscountAmount > itemsTotal {
			return ErrInvalidOrder
		}
		order, err = s.createOrderWithStores(ctx, store, stock, input.Order, itemsTotal-input.Order.DiscountAmount, true)
	}
	if err != nil {
		return err
	}

	if _, err = s.completePaymentWithStore(ctx, store, order.ID, CompletePaymentInput{
		OrderID: order.ID, Method: input.Payment.Method, TenderedAmount: input.Payment.TenderedAmount, StoreName: input.StoreName,
		UserID: input.Order.UserID, TransferSlip: input.Payment.TransferSlip,
	}); err != nil {
		return err
	}
	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit paid order transaction: %w", err)
	}
	return nil
}

func (s *Service) GetOrder(ctx context.Context, id string) (*Order, error) {
	orderID, err := parseUUID(id)
	if err != nil {
		return nil, err
	}
	order, err := s.queries.GetOrderByID(ctx, orderID)
	if err != nil {
		return nil, ErrOrderNotFound
	}
	return s.loadOrder(ctx, order, true)
}

func (s *Service) CompletePayment(ctx context.Context, input CompletePaymentInput) (*ReceiptSnapshot, error) {
	return s.completePaymentWithStore(ctx, s.queries, input.OrderID, input)
}

func (s *Service) completePaymentWithStore(ctx context.Context, store orderStore, orderIDValue string, input CompletePaymentInput) (*ReceiptSnapshot, error) {
	orderID, err := parseUUID(orderIDValue)
	if err != nil {
		return nil, ErrInvalidOrder
	}

	order, err := store.GetOrderByID(ctx, orderID)
	if err != nil {
		return nil, ErrOrderNotFound
	}

	if (input.TransferSlip != nil && input.UserID == "") ||
		(input.UserID != "" && order.UserID.Valid && order.UserID.String() != input.UserID) {
		return nil, ErrSlipAccessDenied
	}
	contentType, err := transferSlipContentType(input.TransferSlip, input.Method)
	if err != nil {
		return nil, err
	}

	if payment, err := store.GetPaymentByOrderID(ctx, orderID); err == nil {
		if err := checkExistingSlip(payment, input.TransferSlip); err != nil {
			return nil, err
		}
		return s.loadReceiptSnapshotWithStore(ctx, store, order, payment, input.StoreName)
	} else if !errors.Is(err, pgx.ErrNoRows) {
		return nil, fmt.Errorf("looking up payment: %w", err)
	}

	total := order.TotalAmount

	if input.Method == "promptpay" {
		if input.TenderedAmount != total {
			return nil, ErrInvalidOrder
		}
	} else if input.TenderedAmount < total {
		return nil, ErrInvalidOrder
	}

	changeDue := input.TenderedAmount - total
	if input.Method == "promptpay" {
		changeDue = 0
	}

	payment, err := store.CreatePayment(ctx, sqlc.CreatePaymentParams{
		OrderID:         orderID,
		Method:          input.Method,
		TenderedAmount:  input.TenderedAmount,
		ChangeDue:       changeDue,
		SlipPhoto:       input.TransferSlip,
		SlipContentType: pgtype.Text{String: contentType, Valid: contentType != ""},
	})
	if err != nil {
		if existing, lookupErr := store.GetPaymentByOrderID(ctx, orderID); lookupErr == nil {
			if err := checkExistingSlip(existing, input.TransferSlip); err != nil {
				return nil, err
			}
			return s.loadReceiptSnapshotWithStore(ctx, store, order, existing, input.StoreName)
		}
		return nil, fmt.Errorf("creating payment: %w", err)
	}

	return s.loadReceiptSnapshotWithStore(ctx, store, order, payment, input.StoreName)
}

func (s *Service) GetReceipt(ctx context.Context, id string, storeName string) (*ReceiptSnapshot, error) {
	orderID, err := parseUUID(id)
	if err != nil {
		return nil, ErrInvalidOrder
	}
	order, err := s.queries.GetOrderByID(ctx, orderID)
	if err != nil {
		return nil, ErrOrderNotFound
	}
	payment, err := s.queries.GetPaymentByOrderID(ctx, orderID)
	if err != nil {
		return nil, ErrOrderNotFound
	}
	return s.loadReceiptSnapshot(ctx, order, payment, storeName)
}

func (s *Service) createOrderWithStores(ctx context.Context, store orderStore, inventoryService inventoryGateway, input CreateOrderInput, totalAmount int64, created bool) (*Order, error) {
	orderRow, err := store.CreateOrder(ctx, sqlc.CreateOrderParams{
		ClientUuid:     input.ClientUUID,
		UserID:         mustParseUUID(input.UserID),
		Status:         "completed",
		TotalAmount:    totalAmount,
		DiscountAmount: input.DiscountAmount,
	})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			existing, lookupErr := store.GetOrderByClientUUID(ctx, input.ClientUUID)
			if lookupErr != nil {
				return nil, fmt.Errorf("loading existing order: %w", lookupErr)
			}
			return s.loadOrder(ctx, existing, false)
		}
		return nil, fmt.Errorf("creating order: %w", err)
	}

	for _, item := range input.Items {
		subtotal := int64(item.Quantity) * item.UnitPrice
		variantID, err := parseUUID(item.VariantID)
		if err != nil {
			return nil, err
		}
		variant, err := store.GetVariant(ctx, variantID)
		if err != nil {
			return nil, fmt.Errorf("loading variant cost for %s: %w", item.VariantID, err)
		}
		costAtSale := pgtype.Int8{}
		if variant.Cost.Valid {
			costAtSale.Int64 = variant.Cost.Int64
			costAtSale.Valid = true
		}
		if _, err := store.CreateOrderItem(ctx, sqlc.CreateOrderItemParams{
			OrderID:    orderRow.ID,
			VariantID:  variantID,
			Quantity:   item.Quantity,
			UnitPrice:  item.UnitPrice,
			Subtotal:   subtotal,
			CostAtSale: costAtSale,
		}); err != nil {
			return nil, fmt.Errorf("creating order item: %w", err)
		}
		if _, err := inventoryService.DeductStock(ctx, item.VariantID, int64(item.Quantity), orderRow.ID.String()); err != nil {
			if errors.Is(err, inventory.ErrNegativeStock) {
				return nil, ErrInsufficientStock
			}
			return nil, fmt.Errorf("deducting stock: %w", err)
		}
	}

	return s.loadOrderWithStore(ctx, store, orderRow, created)
}

func (s *Service) loadReceiptSnapshot(ctx context.Context, order sqlc.Order, payment sqlc.Payment, storeName string) (*ReceiptSnapshot, error) {
	return s.loadReceiptSnapshotWithStore(ctx, s.queries, order, payment, storeName)
}

func (s *Service) loadReceiptSnapshotWithStore(ctx context.Context, store orderStore, order sqlc.Order, payment sqlc.Payment, storeName string) (*ReceiptSnapshot, error) {
	items, err := store.ListOrderItemsByOrderID(ctx, order.ID)
	if err != nil {
		return nil, fmt.Errorf("loading receipt items: %w", err)
	}

	receiptItems := make([]ReceiptItem, 0, len(items))
	for _, item := range items {
		variant, err := store.GetVariant(ctx, item.VariantID)
		name := item.VariantID.String()
		if err == nil {
			name = variant.Name
		}
		receiptItems = append(receiptItems, ReceiptItem{
			Name:      name,
			Quantity:  item.Quantity,
			UnitPrice: item.UnitPrice,
			Subtotal:  item.Subtotal,
		})
	}

	return &ReceiptSnapshot{
		HasTransferSlip: len(payment.SlipPhoto) > 0,
		StoreName:       storeName,
		PaidAt:          payment.PaidAt.Time.Format("2006-01-02T15:04:05Z07:00"),
		OrderID:         order.ID.String(),
		Items:           receiptItems,
		DiscountAmount:  order.DiscountAmount,
		TotalAmount:     order.TotalAmount,
		PaymentMethod:   payment.Method,
		TenderedAmount:  payment.TenderedAmount,
		ChangeDue:       payment.ChangeDue,
	}, nil
}

func (s *Service) loadOrder(ctx context.Context, row sqlc.Order, created bool) (*Order, error) {
	return s.loadOrderWithStore(ctx, s.queries, row, created)
}

func (s *Service) loadOrderWithStore(ctx context.Context, store orderStore, row sqlc.Order, created bool) (*Order, error) {
	items, err := store.ListOrderItemsByOrderID(ctx, row.ID)
	if err != nil {
		return nil, fmt.Errorf("loading order items: %w", err)
	}
	order := toOrder(row, items)
	order.Created = created
	return &order, nil
}

func validateCreateOrderInput(input CreateOrderInput) error {
	if input.ClientUUID == "" || input.UserID == "" {
		return ErrInvalidOrder
	}
	if _, err := parseUUID(input.UserID); err != nil {
		return ErrInvalidOrder
	}
	if len(input.Items) == 0 {
		return ErrInvalidOrder
	}
	if input.DiscountAmount < 0 {
		return ErrInvalidOrder
	}
	for _, item := range input.Items {
		if item.VariantID == "" || item.Quantity <= 0 {
			return ErrInvalidOrder
		}
		if _, err := parseUUID(item.VariantID); err != nil {
			return ErrInvalidOrder
		}
	}
	return nil
}

func totalFor(items []OrderItemInput) int64 {
	var total int64
	for _, item := range items {
		total += int64(item.Quantity) * item.UnitPrice
	}
	return total
}

func parseUUID(value string) (pgtype.UUID, error) {
	var id pgtype.UUID
	if err := id.Scan(value); err != nil {
		return pgtype.UUID{}, fmt.Errorf("invalid id: %w", err)
	}
	return id, nil
}

func mustParseUUID(value string) pgtype.UUID {
	id, _ := parseUUID(value)
	return id
}

func toOrder(row sqlc.Order, items []sqlc.ListOrderItemsByOrderIDRow) Order {
	order := Order{
		ID:             row.ID.String(),
		ClientUUID:     row.ClientUuid,
		UserID:         row.UserID.String(),
		Status:         row.Status,
		DiscountAmount: row.DiscountAmount,
		TotalAmount:    row.TotalAmount,
		CreatedAt:      row.CreatedAt.Time.Format("2006-01-02T15:04:05Z07:00"),
		UpdatedAt:      row.UpdatedAt.Time.Format("2006-01-02T15:04:05Z07:00"),
		Items:          make([]OrderItem, 0, len(items)),
	}
	for _, item := range items {
		order.Items = append(order.Items, OrderItem{
			ID:        item.ID.String(),
			OrderID:   item.OrderID.String(),
			VariantID: item.VariantID.String(),
			Quantity:  item.Quantity,
			UnitPrice: item.UnitPrice,
			Subtotal:  item.Subtotal,
			CreatedAt: item.CreatedAt.Time.Format("2006-01-02T15:04:05Z07:00"),
		})
	}
	return order
}
