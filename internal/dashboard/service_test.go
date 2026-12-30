package dashboard

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgtype"

	"github.com/zestzero/openpos/db/sqlc"
)

func TestServiceSummaryBuildsSevenDayTrendAndToday(t *testing.T) {
	t.Parallel()

	fixed := time.Date(2026, 12, 28, 15, 0, 0, 0, time.UTC)
	queries := &fakeDashboardQueries{
		dailySales: []sqlc.ListDailyPaidSalesInRangeRow{
			{SaleDate: pgtype.Date{Time: time.Date(2026, 12, 27, 0, 0, 0, 0, time.UTC), Valid: true}, TotalSatang: 10000},
		},
		methodTotals: []sqlc.ListPaymentTotalsByMethodInRangeRow{
			{Method: "cash", TotalSatang: 3000, TransactionCount: 2},
			{Method: "promptpay", TotalSatang: 7000, TransactionCount: 3},
		},
		recent: []sqlc.ListRecentPaidOrdersInRangeRow{
			{
				ID:          pgtype.UUID{Bytes: [16]byte{0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 4, 0x10, 0x48}, Valid: true},
				Method:      "cash",
				TotalAmount: 18500,
				PaidAt:      pgtype.Timestamptz{Time: fixed.Add(-2 * time.Hour), Valid: true},
			},
		},
		stockCounts: sqlc.CountStockAttentionRow{OutOfStockCount: 1, LowStockCount: 2},
		stockItems: []sqlc.ListStockAttentionVariantsRow{
			{ID: pgtype.UUID{Valid: true}, ProductName: "Tea", VariantName: "Tin", Sku: "TEA-1", StockLevel: 0},
		},
	}

	service := NewService(queries).WithClock(func() time.Time { return fixed })
	summary, err := service.Summary(context.Background())
	if err != nil {
		t.Fatalf("Summary returned error: %v", err)
	}

	if len(summary.Trend.Days) != 7 {
		t.Fatalf("expected 7 trend days, got %d", len(summary.Trend.Days))
	}
	if summary.Trend.Days[6].Date != "2026-12-28" || summary.Trend.Days[5].TotalSatang != 10000 {
		t.Fatalf("unexpected trend days: %+v", summary.Trend.Days)
	}
	if summary.Today.TotalSatang != 10000 || summary.Today.TransactionCount != 5 {
		t.Fatalf("unexpected today summary: %+v", summary.Today)
	}
	if len(summary.Today.Methods) != 2 || summary.Today.Methods[0].SharePct+summary.Today.Methods[1].SharePct != 100 {
		t.Fatalf("unexpected payment mix: %+v", summary.Today.Methods)
	}
	if len(summary.RecentTransactions) != 1 || summary.RecentTransactions[0].ReceiptID != "#1048" {
		t.Fatalf("unexpected recent transactions: %+v", summary.RecentTransactions)
	}
	if summary.StockAttention.OutOfStockCount != 1 || len(summary.StockAttention.Items) != 1 {
		t.Fatalf("unexpected stock attention: %+v", summary.StockAttention)
	}
}

func TestServicePropagatesQueryErrors(t *testing.T) {
	t.Parallel()

	service := NewService(&fakeDashboardQueries{dailySalesErr: errors.New("boom")})
	if _, err := service.Summary(context.Background()); err == nil {
		t.Fatal("expected error from Summary")
	}
}

func TestHandlerSummaryEndpoint(t *testing.T) {
	t.Parallel()

	handler := NewHandler(&fakeDashboardService{
		summary: Summary{
			Trend: TrendSummary{StartDate: "2026-12-22", EndDate: "2026-12-28", Days: []TrendDay{{Date: "2026-12-28"}}},
			Today: TodaySummary{TotalSatang: 1000, TransactionCount: 1},
		},
	})

	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodGet, "/summary", nil)
	handler.Routes().ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", rec.Code)
	}
	var payload struct {
		Data Summary `json:"data"`
	}
	if err := json.NewDecoder(rec.Body).Decode(&payload); err != nil {
		t.Fatalf("decode response: %v", err)
	}
	if payload.Data.Today.TotalSatang != 1000 {
		t.Fatalf("unexpected payload: %+v", payload.Data)
	}
}

type fakeDashboardQueries struct {
	dailySales       []sqlc.ListDailyPaidSalesInRangeRow
	dailySalesErr    error
	methodTotals     []sqlc.ListPaymentTotalsByMethodInRangeRow
	methodTotalsErr  error
	recent           []sqlc.ListRecentPaidOrdersInRangeRow
	recentErr        error
	stockItems       []sqlc.ListStockAttentionVariantsRow
	stockItemsErr    error
	stockCounts      sqlc.CountStockAttentionRow
	stockCountsErr   error
}

func (f *fakeDashboardQueries) ListDailyPaidSalesInRange(ctx context.Context, arg sqlc.ListDailyPaidSalesInRangeParams) ([]sqlc.ListDailyPaidSalesInRangeRow, error) {
	return f.dailySales, f.dailySalesErr
}

func (f *fakeDashboardQueries) ListPaymentTotalsByMethodInRange(ctx context.Context, arg sqlc.ListPaymentTotalsByMethodInRangeParams) ([]sqlc.ListPaymentTotalsByMethodInRangeRow, error) {
	return f.methodTotals, f.methodTotalsErr
}

func (f *fakeDashboardQueries) ListRecentPaidOrdersInRange(ctx context.Context, arg sqlc.ListRecentPaidOrdersInRangeParams) ([]sqlc.ListRecentPaidOrdersInRangeRow, error) {
	return f.recent, f.recentErr
}

func (f *fakeDashboardQueries) ListStockAttentionVariants(ctx context.Context) ([]sqlc.ListStockAttentionVariantsRow, error) {
	return f.stockItems, f.stockItemsErr
}

func (f *fakeDashboardQueries) CountStockAttention(ctx context.Context) (sqlc.CountStockAttentionRow, error) {
	return f.stockCounts, f.stockCountsErr
}

type fakeDashboardService struct {
	summary Summary
	err     error
}

func (f *fakeDashboardService) Summary(ctx context.Context) (Summary, error) {
	if f.err != nil {
		return Summary{}, f.err
	}
	return f.summary, nil
}