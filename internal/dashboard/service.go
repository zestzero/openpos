package dashboard

import (
	"context"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgtype"

	"github.com/zestzero/openpos/db/sqlc"
)

const lowStockThreshold int64 = 10

type dashboardStore interface {
	ListDailyPaidSalesInRange(ctx context.Context, arg sqlc.ListDailyPaidSalesInRangeParams) ([]sqlc.ListDailyPaidSalesInRangeRow, error)
	ListPaymentTotalsByMethodInRange(ctx context.Context, arg sqlc.ListPaymentTotalsByMethodInRangeParams) ([]sqlc.ListPaymentTotalsByMethodInRangeRow, error)
	ListRecentPaidOrdersInRange(ctx context.Context, arg sqlc.ListRecentPaidOrdersInRangeParams) ([]sqlc.ListRecentPaidOrdersInRangeRow, error)
	ListStockAttentionVariants(ctx context.Context) ([]sqlc.ListStockAttentionVariantsRow, error)
	CountStockAttention(ctx context.Context) (sqlc.CountStockAttentionRow, error)
}

type Service struct {
	queries dashboardStore
	now     func() time.Time
}

func NewService(queries dashboardStore) *Service {
	return &Service{
		queries: queries,
		now:     time.Now,
	}
}

func (s *Service) WithClock(now func() time.Time) *Service {
	s.now = now
	return s
}

type TrendDay struct {
	Date        string `json:"date"`
	TotalSatang int64  `json:"total_satang"`
}

type TrendSummary struct {
	StartDate string     `json:"start_date"`
	EndDate   string     `json:"end_date"`
	Days      []TrendDay `json:"days"`
}

type PaymentMethodSummary struct {
	Method            string `json:"method"`
	TotalSatang       int64  `json:"total_satang"`
	TransactionCount  int64  `json:"transaction_count"`
	SharePct          int    `json:"share_pct"`
}

type TodaySummary struct {
	TotalSatang       int64                  `json:"total_satang"`
	TransactionCount  int64                  `json:"transaction_count"`
	Methods           []PaymentMethodSummary `json:"methods"`
}

type RecentTransaction struct {
	ReceiptID   string    `json:"receipt_id"`
	OrderID     string    `json:"order_id"`
	PaidAt      time.Time `json:"paid_at"`
	Method      string    `json:"method"`
	TotalSatang int64     `json:"total_satang"`
}

type StockAttentionItem struct {
	VariantID   string `json:"variant_id"`
	Label       string `json:"label"`
	SKU         string `json:"sku"`
	StockLevel  int64  `json:"stock_level"`
	Status      string `json:"status"`
}

type StockAttentionSummary struct {
	OutOfStockCount int64                `json:"out_of_stock_count"`
	LowStockCount   int64                `json:"low_stock_count"`
	Items           []StockAttentionItem `json:"items"`
}

type Summary struct {
	Trend               TrendSummary            `json:"trend"`
	Today               TodaySummary            `json:"today"`
	RecentTransactions  []RecentTransaction     `json:"recent_transactions"`
	StockAttention      StockAttentionSummary   `json:"stock_attention"`
}

func utcDayBounds(day time.Time) (start time.Time, end time.Time) {
	year, month, date := day.UTC().Date()
	start = time.Date(year, month, date, 0, 0, 0, 0, time.UTC)
	end = start.AddDate(0, 0, 1)
	return start, end
}

func formatReceiptID(orderID pgtype.UUID) string {
	if !orderID.Valid {
		return "#----"
	}
	raw := strings.ReplaceAll(orderID.String(), "-", "")
	if len(raw) < 4 {
		return "#" + raw
	}
	return "#" + strings.ToUpper(raw[len(raw)-4:])
}

func stockStatus(level int64) string {
	if level == 0 {
		return "out_of_stock"
	}
	if level > 0 && level < lowStockThreshold {
		return "low_stock"
	}
	return "ok"
}

// Summary builds the ERP dashboard snapshot for the last seven days and today (UTC).
func (s *Service) Summary(ctx context.Context) (Summary, error) {
	now := s.now().UTC()
	todayStart, todayEnd := utcDayBounds(now)
	trendStart := todayStart.AddDate(0, 0, -6)
	trendEnd := todayEnd

	trendRows, err := s.queries.ListDailyPaidSalesInRange(ctx, sqlc.ListDailyPaidSalesInRangeParams{
		PaidAt:   pgtype.Timestamptz{Time: trendStart, Valid: true},
		PaidAt_2: pgtype.Timestamptz{Time: trendEnd, Valid: true},
	})
	if err != nil {
		return Summary{}, fmt.Errorf("listing daily paid sales: %w", err)
	}

	byDate := make(map[string]int64, len(trendRows))
	for _, row := range trendRows {
		if !row.SaleDate.Valid {
			continue
		}
		key := row.SaleDate.Time.UTC().Format("2006-01-02")
		byDate[key] = row.TotalSatang
	}

	days := make([]TrendDay, 0, 7)
	for offset := 0; offset < 7; offset++ {
		day := trendStart.AddDate(0, 0, offset)
		key := day.Format("2006-01-02")
		days = append(days, TrendDay{
			Date:        key,
			TotalSatang: byDate[key],
		})
	}

	methodRows, err := s.queries.ListPaymentTotalsByMethodInRange(ctx, sqlc.ListPaymentTotalsByMethodInRangeParams{
		PaidAt:   pgtype.Timestamptz{Time: todayStart, Valid: true},
		PaidAt_2: pgtype.Timestamptz{Time: todayEnd, Valid: true},
	})
	if err != nil {
		return Summary{}, fmt.Errorf("listing today payment mix: %w", err)
	}

	var todayTotal int64
	var todayCount int64
	for _, row := range methodRows {
		todayTotal += row.TotalSatang
		todayCount += row.TransactionCount
	}

	methods := make([]PaymentMethodSummary, 0, len(methodRows))
	for _, row := range methodRows {
		share := 0
		if todayTotal > 0 {
			share = int((row.TotalSatang * 100) / todayTotal)
		}
		methods = append(methods, PaymentMethodSummary{
			Method:           row.Method,
			TotalSatang:      row.TotalSatang,
			TransactionCount: row.TransactionCount,
			SharePct:         share,
		})
	}

	recentRows, err := s.queries.ListRecentPaidOrdersInRange(ctx, sqlc.ListRecentPaidOrdersInRangeParams{
		PaidAt:   pgtype.Timestamptz{Time: todayStart, Valid: true},
		PaidAt_2: pgtype.Timestamptz{Time: todayEnd, Valid: true},
	})
	if err != nil {
		return Summary{}, fmt.Errorf("listing recent paid orders: %w", err)
	}

	recent := make([]RecentTransaction, 0, len(recentRows))
	for _, row := range recentRows {
		paidAt := row.PaidAt.Time.UTC()
		if !row.PaidAt.Valid {
			paidAt = time.Time{}
		}
		recent = append(recent, RecentTransaction{
			ReceiptID:   formatReceiptID(row.ID),
			OrderID:     row.ID.String(),
			PaidAt:      paidAt,
			Method:      row.Method,
			TotalSatang: row.TotalAmount,
		})
	}

	stockCounts, err := s.queries.CountStockAttention(ctx)
	if err != nil {
		return Summary{}, fmt.Errorf("counting stock attention: %w", err)
	}

	stockRows, err := s.queries.ListStockAttentionVariants(ctx)
	if err != nil {
		return Summary{}, fmt.Errorf("listing stock attention variants: %w", err)
	}

	items := make([]StockAttentionItem, 0, len(stockRows))
	for _, row := range stockRows {
		label := row.ProductName
		if row.VariantName != "" && row.VariantName != row.ProductName {
			label = row.ProductName + " · " + row.VariantName
		}
		items = append(items, StockAttentionItem{
			VariantID:  row.ID.String(),
			Label:      label,
			SKU:        row.Sku,
			StockLevel: row.StockLevel,
			Status:     stockStatus(row.StockLevel),
		})
	}

	return Summary{
		Trend: TrendSummary{
			StartDate: trendStart.Format("2006-01-02"),
			EndDate:   todayStart.Format("2006-01-02"),
			Days:      days,
		},
		Today: TodaySummary{
			TotalSatang:      todayTotal,
			TransactionCount: todayCount,
			Methods:          methods,
		},
		RecentTransactions: recent,
		StockAttention: StockAttentionSummary{
			OutOfStockCount: stockCounts.OutOfStockCount,
			LowStockCount:   stockCounts.LowStockCount,
			Items:           items,
		},
	}, nil
}